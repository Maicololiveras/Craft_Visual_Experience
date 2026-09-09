package core

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"image"
	_ "image/jpeg"
	_ "image/png"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"time"
)

type ElementProperties struct {
	Text     *string `json:"text,omitempty"`
	Hidden   *bool   `json:"hidden,omitempty"`
	FontSize *int    `json:"fontSize,omitempty"`
	Padding  *int    `json:"padding,omitempty"`
	Radius   *int    `json:"radius,omitempty"`
}
type ElementChange struct {
	ViewID     string            `json:"viewId"`
	ElementID  string            `json:"elementId"`
	Properties ElementProperties `json:"properties"`
}
type EditRequest struct {
	Revision    string          `json:"revision"`
	DirectionID string          `json:"directionId"`
	Changes     []ElementChange `json:"changes"`
}

var elementID = regexp.MustCompile(`^(headline|description|primary|item-[0-7]|field-([0-9]|1[01]))$`)
var artifactID = regexp.MustCompile(`^[a-f0-9]{24}$`)

func validateProperties(id string, p ElementProperties) error {
	if !elementID.MatchString(id) {
		return errors.New("element is not editable")
	}
	if p.Text != nil && len(*p.Text) > 4000 {
		return errors.New("text exceeds 4000 bytes")
	}
	if p.FontSize != nil && (*p.FontSize < 8 || *p.FontSize > 96) {
		return errors.New("fontSize must be 8–96")
	}
	for _, v := range []*int{p.Padding, p.Radius} {
		if v != nil && (*v < 0 || *v > 64) {
			return errors.New("padding/radius must be 0–64")
		}
	}
	return nil
}
func mergeProperties(old, patch ElementProperties) ElementProperties {
	if patch.Text != nil {
		old.Text = patch.Text
	}
	if patch.Hidden != nil {
		old.Hidden = patch.Hidden
	}
	if patch.FontSize != nil {
		old.FontSize = patch.FontSize
	}
	if patch.Padding != nil {
		old.Padding = patch.Padding
	}
	if patch.Radius != nil {
		old.Radius = patch.Radius
	}
	return old
}
func editableWorkflow(root, revision string) (Workflow, error) {
	w, err := LoadWorkflow(root)
	if err != nil {
		return w, err
	}
	if revision != fmt.Sprintf("r%d", w.Revision) {
		return w, errors.New("stale revision; refresh Studio")
	}
	if w.Stage != StageReviewing {
		return w, errors.New("manual edits require an active review; finish pending feedback first")
	}
	var drafts struct {
		Drafts []struct {
			Revision string `json:"revision"`
		} `json:"drafts"`
	}
	if err := readJSON(filepath.Join(root, ".craft", "studio-review.json"), &drafts); err != nil && !errors.Is(err, os.ErrNotExist) {
		return w, err
	}
	for _, d := range drafts.Drafts {
		if d.Revision == revision {
			return w, errors.New("send or discard current drafts before editing")
		}
	}
	return w, nil
}
func EditDesign(root, specPath, baseURL string) (Workflow, error) {
	var req EditRequest
	if err := readJSON(specPath, &req); err != nil {
		return Workflow{}, err
	}
	w, err := editableWorkflow(root, req.Revision)
	if err != nil {
		return w, err
	}
	if w.SelectedDirection != req.DirectionID || len(req.Changes) == 0 || len(req.Changes) > 24 {
		return w, errors.New("selected direction and 1–24 changes required")
	}
	var screens ScreensSpec
	if err = readJSON(filepath.Join(root, ".codegraft", "screen-spec.json"), &screens); err != nil {
		return w, err
	}
	for _, change := range req.Changes {
		if err = validateProperties(change.ElementID, change.Properties); err != nil {
			return w, err
		}
		found := false
		for i := range screens.Screens {
			screen := &screens.Screens[i]
			if screen.ID == change.ViewID {
				found = true
				if strings.HasPrefix(change.ElementID, "item-") {
					var n int
					fmt.Sscanf(change.ElementID, "item-%d", &n)
					if n >= len(screen.Items) {
						return w, errors.New("item no longer exists")
					}
				}
				if strings.HasPrefix(change.ElementID, "field-") {
					var n int
					fmt.Sscanf(change.ElementID, "field-%d", &n)
					if n >= len(screen.Fields) && !(n == 0 && len(screen.Fields) == 0) {
						return w, errors.New("field no longer exists")
					}
				}
				if screen.Elements == nil {
					screen.Elements = map[string]ElementProperties{}
				}
				screen.Elements[change.ElementID] = mergeProperties(screen.Elements[change.ElementID], change.Properties)
			}
		}
		if !found {
			return w, errors.New("unknown view")
		}
	}
	// Archive the source revision even when upgrading an older project.
	if _, err = ArchiveDesign(root); err != nil {
		return w, err
	}
	temp := filepath.Join(root, ".codegraft", ".edit-"+ID()+".json")
	if err = AtomicJSON(temp, screens); err != nil {
		return w, err
	}
	defer os.Remove(temp)
	next, err := RenderScreens(root, temp, baseURL)
	if err != nil {
		return next, err
	}
	_, err = persistEvent(root, map[string]any{"id": ID(), "kind": "design.edited", "projectId": w.ProjectID, "revision": fmt.Sprintf("r%d", next.Revision), "previousRevision": req.Revision, "directionId": w.SelectedDirection, "author": "user", "changes": req.Changes})
	return next, err
}

type Artifact struct {
	Schema      string      `json:"schema"`
	ID          string      `json:"id"`
	ProjectID   string      `json:"projectId"`
	Title       string      `json:"title"`
	Revision    string      `json:"revision"`
	DirectionID string      `json:"directionId"`
	CreatedAt   string      `json:"createdAt"`
	Platform    string      `json:"platform"`
	Preview     string      `json:"preview"`
	HTML        string      `json:"html,omitempty"`
	Design      DesignSpec  `json:"design"`
	Screens     ScreensSpec `json:"screens"`
}

func ArchiveDesign(root string) (Artifact, error) {
	w, err := LoadWorkflow(root)
	if err != nil {
		return Artifact{}, err
	}
	var design DesignSpec
	if err = readJSON(filepath.Join(root, ".codegraft", "design-spec.json"), &design); err != nil {
		return Artifact{}, err
	}
	screens := ScreensSpec{Schema: "craft.screens.v1", Screens: []ScreenSpec{}}
	if w.SelectedDirection != "" {
		if err = readJSON(filepath.Join(root, ".codegraft", "screen-spec.json"), &screens); err != nil {
			return Artifact{}, err
		}
	}
	if err = prepareArtwork(root, &design, screens.Screens); err != nil {
		return Artifact{}, err
	}
	identity, _ := json.Marshal(map[string]any{"revision": w.Revision, "design": design, "screens": screens, "direction": w.SelectedDirection})
	id := hash(identity)[:24]
	file := filepath.Join(root, ".codegraft", "artifacts", id+".json")
	var existing Artifact
	if readJSON(file, &existing) == nil {
		return existing, nil
	}
	artifact := Artifact{Schema: "craft.artifact.v1", ID: id, ProjectID: design.ProjectID, Title: design.Title, Revision: fmt.Sprintf("r%d", w.Revision), DirectionID: w.SelectedDirection, CreatedAt: time.Now().UTC().Format(time.RFC3339Nano), Platform: design.Platform, Design: design, Screens: screens}
	relative := ".codegraft/cards/library/" + id
	dir := filepath.Join(root, filepath.FromSlash(relative))
	if err = os.MkdirAll(dir, 0700); err != nil {
		return artifact, err
	}
	direction := design.Directions[0]
	index := 0
	for i, d := range design.Directions {
		if d.ID == w.SelectedDirection {
			direction = d
			index = i
		}
	}
	preview := renderDirection(design, direction, index)
	first := ScreenSpec{ID: "home", Title: design.Title, Headline: design.Summary, Primary: design.PrimaryAction, Items: design.Features}
	if len(screens.Screens) > 0 {
		first = screens.Screens[0]
		preview = renderScreen(design, direction, first, 0)
	}
	artifact.Preview = relative + "/preview.svg"
	if err = atomicWrite(filepath.Join(dir, "preview.svg"), []byte(preview)); err != nil {
		return artifact, err
	}
	if design.Platform != "tui" {
		views := screens.Screens
		if len(views) == 0 {
			views = []ScreenSpec{first}
		}
		artifact.HTML = relative + "/index.html"
		if err = atomicWrite(filepath.Join(dir, "index.html"), []byte(renderPrototypeBundle(design, direction, first, views))); err != nil {
			return artifact, err
		}
	} else {
		if err = atomicWrite(filepath.Join(dir, "preview.ansi"), []byte(renderTUI(design, direction, first))); err != nil {
			return artifact, err
		}
	}
	if err = AtomicJSON(filepath.Join(dir, "design.json"), map[string]any{"design": design, "screens": screens}); err != nil {
		return artifact, err
	}
	return artifact, AtomicJSON(file, artifact)
}
func GetArtifact(root, id string) (Artifact, error) {
	var a Artifact
	if !artifactID.MatchString(id) {
		return a, errors.New("invalid artifact ID")
	}
	err := readJSON(filepath.Join(root, ".codegraft", "artifacts", id+".json"), &a)
	return a, err
}
func ListArtifacts(root string) ([]map[string]any, error) {
	files, err := filepath.Glob(filepath.Join(root, ".codegraft", "artifacts", "*.json"))
	if err != nil {
		return nil, err
	}
	items := []map[string]any{}
	for _, p := range files {
		var a Artifact
		if err = readJSON(p, &a); err != nil {
			return nil, err
		}
		items = append(items, map[string]any{"id": a.ID, "projectId": a.ProjectID, "title": a.Title, "revision": a.Revision, "directionId": a.DirectionID, "createdAt": a.CreatedAt, "platform": a.Platform, "preview": a.Preview, "html": a.HTML, "views": len(a.Screens.Screens)})
	}
	sort.Slice(items, func(i, j int) bool { return items[i]["createdAt"].(string) > items[j]["createdAt"].(string) })
	return items, nil
}
func RestoreArtifact(root, id, revision, baseURL string) (Workflow, error) {
	w, err := editableWorkflow(root, revision)
	if err != nil {
		return w, err
	}
	a, err := GetArtifact(root, id)
	if err != nil {
		return w, err
	}
	if a.ProjectID != w.ProjectID || a.DirectionID != w.SelectedDirection || len(a.Screens.Screens) == 0 {
		return w, errors.New("restore a screen revision from the same project and direction")
	}
	if _, err = ArchiveDesign(root); err != nil {
		return w, err
	}
	old, err := os.ReadFile(filepath.Join(root, ".codegraft", "design-spec.json"))
	if err != nil {
		return w, err
	}
	if err = AtomicJSON(filepath.Join(root, ".codegraft", "design-spec.json"), a.Design); err != nil {
		return w, err
	}
	temp := filepath.Join(root, ".codegraft", ".restore-"+ID()+".json")
	if err = AtomicJSON(temp, a.Screens); err != nil {
		return w, err
	}
	defer os.Remove(temp)
	next, err := renderScreens(root, temp, baseURL, false)
	if err != nil {
		_ = atomicWrite(filepath.Join(root, ".codegraft", "design-spec.json"), old)
		return next, err
	}
	_, err = persistEvent(root, map[string]any{"id": ID(), "kind": "design.restored", "projectId": w.ProjectID, "revision": fmt.Sprintf("r%d", next.Revision), "previousRevision": revision, "directionId": w.SelectedDirection, "artifactId": id, "author": "user"})
	return next, err
}
func ExportArtifact(root, id, format string) (map[string]any, error) {
	a, err := GetArtifact(root, id)
	if err != nil {
		return nil, err
	}
	name := ""
	switch format {
	case "html":
		if a.HTML == "" {
			return nil, errors.New("TUI export uses ANSI")
		}
		name = "index.html"
	case "svg":
		name = "preview.svg"
	case "json":
		name = "design.json"
	case "ansi":
		if a.Platform != "tui" {
			return nil, errors.New("ANSI requires TUI")
		}
		name = "preview.ansi"
	default:
		return nil, errors.New("unsupported binary export format")
	}
	relative := ".codegraft/cards/library/" + id + "/" + name
	b, err := os.ReadFile(filepath.Join(root, filepath.FromSlash(relative)))
	if err != nil {
		return nil, err
	}
	return map[string]any{"artifactId": id, "path": relative, "format": format, "sha256": hash(b), "bytes": len(b)}, nil
}

type ReferenceInput struct {
	Notify    bool   `json:"notify,omitempty"`
	Revision  string `json:"revision,omitempty"`
	Path      string `json:"path"`
	Title     string `json:"title"`
	SourceURL string `json:"sourceUrl"`
	Notes     string `json:"notes"`
}

func AddReference(root, specPath string) (map[string]any, error) {
	var input ReferenceInput
	if err := readJSON(specPath, &input); err != nil {
		return nil, err
	}
	var workflow Workflow
	if input.Notify {
		var e error
		workflow, e = LoadWorkflow(root)
		if e != nil && !errors.Is(e, os.ErrNotExist) {
			return nil, e
		}
		if e == nil && input.Revision != fmt.Sprintf("r%d", workflow.Revision) {
			return nil, errors.New("stale reference revision; refresh Studio")
		}
	}
	base, err := filepath.Abs(root)
	if err != nil {
		return nil, err
	}
	base, err = filepath.EvalSymlinks(base)
	if err != nil {
		return nil, err
	}
	target := input.Path
	if !filepath.IsAbs(target) {
		target = filepath.Join(base, target)
	}
	target, err = filepath.EvalSymlinks(target)
	if err != nil {
		return nil, err
	}
	if !within(base, target) {
		return nil, errors.New("reference must be inside the project")
	}
	info, err := os.Stat(target)
	if err != nil {
		return nil, err
	}
	if info.Size() > 8<<20 {
		return nil, errors.New("reference exceeds 8 MiB")
	}
	data, err := os.ReadFile(target)
	if err != nil {
		return nil, err
	}
	cfg, format, err := image.DecodeConfig(bytes.NewReader(data))
	if err != nil || (format != "png" && format != "jpeg") {
		return nil, errors.New("PNG or JPEG reference required")
	}
	if cfg.Width < 1 || cfg.Height < 1 || int64(cfg.Width)*int64(cfg.Height) > 20_000_000 {
		return nil, errors.New("reference exceeds 20 megapixels")
	}
	if input.SourceURL != "" {
		u, e := url.Parse(input.SourceURL)
		if e != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" || u.User != nil {
			return nil, errors.New("reference source must be an HTTP(S) URL without credentials")
		}
	}
	if len(input.Title) > 120 || len(input.Notes) > 2000 || len(input.SourceURL) > 1000 {
		return nil, errors.New("reference metadata too long")
	}
	img, _, err := image.Decode(bytes.NewReader(data))
	if err != nil {
		return nil, err
	}
	colors := map[string]int{}
	for y := 0; y < cfg.Height; y += max(1, cfg.Height/64) {
		for x := 0; x < cfg.Width; x += max(1, cfg.Width/64) {
			r, g, b, a := img.At(x, y).RGBA()
			if a < 32768 {
				continue
			}
			key := fmt.Sprintf("#%02X%02X%02X", (r>>8)/32*32, (g>>8)/32*32, (b>>8)/32*32)
			colors[key]++
		}
	}
	palette := []string{}
	for c := range colors {
		palette = append(palette, c)
	}
	sort.Slice(palette, func(i, j int) bool {
		if colors[palette[i]] == colors[palette[j]] {
			return palette[i] < palette[j]
		}
		return colors[palette[i]] > colors[palette[j]]
	})
	if len(palette) > 6 {
		palette = palette[:6]
	}
	id := hash(data)[:24]
	ext := ".png"
	if format == "jpeg" {
		ext = ".jpg"
	}
	relative := ".codegraft/cards/references/" + id + ext
	if err = atomicWrite(filepath.Join(root, filepath.FromSlash(relative)), data); err != nil {
		return nil, err
	}
	reference := map[string]any{"id": id, "title": input.Title, "sourceUrl": input.SourceURL, "notes": input.Notes, "path": relative, "sha256": hash(data), "width": cfg.Width, "height": cfg.Height, "palette": palette, "mimeType": "image/" + format}
	if err = AtomicJSON(filepath.Join(root, ".codegraft", "references", id+".json"), reference); err != nil {
		return nil, err
	}
	if input.Notify && workflow.ProjectID != "" {
		envelope, _ := json.Marshal(map[string]any{"reference": reference, "project": workflow.ProjectID, "revision": workflow.Revision})
		key := hash(envelope)
		eventID := key[:8] + "-" + key[8:12] + "-" + key[12:16] + "-" + key[16:20] + "-" + key[20:32]
		_, err = persistEvent(root, map[string]any{"id": eventID, "kind": "reference.added", "projectId": workflow.ProjectID, "revision": fmt.Sprintf("r%d", workflow.Revision), "directionId": workflow.SelectedDirection, "author": "user", "reference": reference})
	}
	return reference, err
}
func ListReferences(root string) ([]map[string]any, error) {
	files, err := filepath.Glob(filepath.Join(root, ".codegraft", "references", "*.json"))
	if err != nil {
		return nil, err
	}
	items := []map[string]any{}
	for _, file := range files {
		var r map[string]any
		if err = readJSON(file, &r); err != nil {
			return nil, err
		}
		items = append(items, r)
	}
	return items, nil
}

// Summaries reflect edited text; exact pixel styles remain in HTML/PNG/PDF.
func effectiveScreenContent(screen ScreenSpec) ScreenSpec {
	text := func(id, original string) string {
		p := screen.Elements[id]
		if p.Hidden != nil && *p.Hidden {
			return ""
		}
		if p.Text != nil {
			return *p.Text
		}
		return original
	}
	screen.Headline = text("headline", screen.Headline)
	screen.Description = text("description", screen.Description)
	screen.Primary = text("primary", screen.Primary)
	items := make([]string, 0, len(screen.Items))
	for i, item := range screen.Items {
		id := fmt.Sprintf("item-%d", i)
		p := screen.Elements[id]
		if p.Hidden != nil && *p.Hidden {
			continue
		}
		items = append(items, text(id, item))
	}
	screen.Items = items
	return screen
}

// Preserve omitted properties without making the agent repeat the entire inspector state.
// Indexed controls need an explicit decision when the underlying list changes.
func preserveScreenEdits(previous ScreensSpec, next *ScreensSpec) error {
	old := map[string]ScreenSpec{}
	for _, screen := range previous.Screens {
		old[screen.ID] = screen
	}
	for i := range next.Screens {
		screen := &next.Screens[i]
		prior, ok := old[screen.ID]
		if screen.Artwork == nil {
			screen.Artwork = prior.Artwork
		}
		if !ok || screen.ResetElements {
			continue
		}
		for id, props := range prior.Elements {
			patch, explicit := screen.Elements[id]
			for _, prefix := range []string{"item-", "field-"} {
				if !strings.HasPrefix(id, prefix) {
					continue
				}
				var n int
				fmt.Sscanf(id, prefix+"%d", &n)
				before, after := prior.Items, screen.Items
				if prefix == "field-" {
					before, after = prior.Fields, screen.Fields
					if len(before) == 0 {
						before = []string{"Nombre"}
					}
					if len(after) == 0 {
						after = []string{"Nombre"}
					}
				}
				if n >= len(after) || n >= len(before) || (!explicit && before[n] != after[n]) {
					return fmt.Errorf("edited element %s/%s changed identity; provide explicit element properties or resetElements for this view", screen.ID, id)
				}
			}
			if screen.Elements == nil {
				screen.Elements = map[string]ElementProperties{}
			}
			screen.Elements[id] = mergeProperties(props, patch)
		}
	}
	return nil
}
