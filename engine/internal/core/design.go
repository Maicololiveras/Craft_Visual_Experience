package core

import (
	"bufio"
	"encoding/json"
	"errors"
	"fmt"
	"html"
	"io"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
)

type DesignSpec struct {
	BaseRevision  string   `json:"baseRevision,omitempty"`
	Artwork       *Artwork `json:"artwork,omitempty"`
	artworkData   map[string]string
	ReferenceIDs  []string        `json:"referenceIds,omitempty"`
	Schema        string          `json:"schema"`
	ProjectID     string          `json:"projectId"`
	Title         string          `json:"title"`
	Summary       string          `json:"summary"`
	Mode          string          `json:"mode"`
	Platform      string          `json:"platform"`
	PrimaryAction string          `json:"primaryAction"`
	Features      []string        `json:"features"`
	Brand         Brand           `json:"brand"`
	Directions    []DirectionSpec `json:"directions,omitempty"`
}

type Brand struct {
	Accent string `json:"accent"`
	Tone   string `json:"tone"`
}

type DirectionSpec struct {
	Proposal    *ScreenSpec `json:"proposal,omitempty"`
	Artwork     *Artwork    `json:"artwork,omitempty"`
	ID          string      `json:"id"`
	Title       string      `json:"title"`
	Description string      `json:"description"`
	Tradeoff    string      `json:"tradeoff"`
	Archetype   string      `json:"archetype"`
}

type ScreensSpec struct {
	BaseRevision string       `json:"baseRevision,omitempty"`
	ReferenceIDs []string     `json:"referenceIds,omitempty"`
	Schema       string       `json:"schema"`
	Screens      []ScreenSpec `json:"screens"`
}

type ScreenSpec struct {
	Scene         *Scene                       `json:"scene,omitempty"`
	Artwork       *Artwork                     `json:"artwork,omitempty"`
	ResetElements bool                         `json:"resetElements,omitempty"`
	Elements      map[string]ElementProperties `json:"elements,omitempty"`
	ID            string                       `json:"id"`
	Title         string                       `json:"title"`
	Kind          string                       `json:"kind"`
	Headline      string                       `json:"headline"`
	Description   string                       `json:"description"`
	Primary       string                       `json:"primary"`
	Items         []string                     `json:"items"`
	States        []string                     `json:"states"`
	Next          string                       `json:"next,omitempty"`
	Fields        []string                     `json:"fields,omitempty"`
}

var safeID = regexp.MustCompile(`^[a-z][a-z0-9-]{1,48}$`)
var safeColor = regexp.MustCompile(`^#[0-9a-fA-F]{6}$`)

func readJSON(path string, target any) error {
	b, err := os.ReadFile(path)
	if err != nil {
		return err
	}
	if len(b) > MaxMessage {
		return errors.New("spec exceeds size limit")
	}
	return json.Unmarshal(b, target)
}

func defaultDirections() []DirectionSpec {
	return []DirectionSpec{
		{ID: "focus", Title: "Foco sereno", Description: "Una tarea principal, navegación contenida y decisiones claras.", Tradeoff: "Muestra menos información simultánea.", Archetype: "focus"},
		{ID: "command", Title: "Centro de mando", Description: "Contexto, métricas y acciones visibles para trabajo intensivo.", Tradeoff: "Requiere mayor familiaridad con el producto.", Archetype: "command"},
		{ID: "canvas", Title: "Espacio visual", Description: "Objetos, estados y relaciones organizados en un lienzo flexible.", Tradeoff: "Necesita más espacio para rendir bien.", Archetype: "canvas"},
	}
}

func validateDesign(s DesignSpec) error {
	if !safeID.MatchString(s.ProjectID) || strings.TrimSpace(s.Title) == "" || len(s.Title) > 80 || len(s.Summary) > 280 || !validPlatform(s.Platform) {
		return errors.New("invalid projectId, title, summary or platform")
	}
	if s.Mode != "new" && s.Mode != "existing" {
		return errors.New("mode must be new or existing")
	}
	if !safeColor.MatchString(s.Brand.Accent) {
		return errors.New("brand accent must be a six-digit hex color")
	}
	if len(s.ReferenceIDs) > 12 {
		return errors.New("at most 12 reference IDs are supported")
	}
	for _, id := range s.ReferenceIDs {
		if !artifactID.MatchString(id) {
			return errors.New("invalid reference ID")
		}
	}
	if len(s.Features) == 0 || len(s.Features) > 8 {
		return errors.New("provide 1 to 8 core features")
	}
	if len(s.Directions) == 0 {
		s.Directions = defaultDirections()
	}
	if len(s.Directions) != 3 {
		return errors.New("exactly three comparable directions are required")
	}
	seen := map[string]bool{}
	for _, d := range s.Directions {
		if !safeID.MatchString(d.ID) || seen[d.ID] || strings.TrimSpace(d.Title) == "" {
			return errors.New("direction IDs and titles must be unique and valid")
		}
		seen[d.ID] = true
		switch d.Archetype {
		case "focus", "command", "canvas":
		default:
			return errors.New("direction archetype must be focus, command or canvas")
		}
	}
	return nil
}

func Shape(root, specPath, baseURL string) (Workflow, error) {
	return shape(root, specPath, baseURL, true)
}
func shape(root, specPath, baseURL string, preserve bool) (Workflow, error) {
	var spec DesignSpec
	if err := readJSON(specPath, &spec); err != nil {
		return Workflow{}, err
	}
	if len(spec.Directions) == 0 {
		spec.Directions = defaultDirections()
	}
	if spec.Brand.Accent == "" {
		spec.Brand.Accent = "#D96C47"
	}
	for i := range spec.Directions {
		if spec.Platform != "tui" && spec.Directions[i].Proposal == nil {
			p := defaultProposal(spec, spec.Directions[i])
			spec.Directions[i].Proposal = &p
		}
	}
	w, loadErr := LoadWorkflow(root)
	updating := loadErr == nil && w.ProjectID == spec.ProjectID && w.Stage == StageDirectionsReady
	if loadErr == nil && w.ProjectID == spec.ProjectID && w.Stage != StageDiscovered && !updating {
		return w, errors.New("direction already selected; iterate screens instead of resetting the project")
	}
	if spec.BaseRevision != "" && (!updating || spec.BaseRevision != fmt.Sprintf("r%d", w.Revision)) {
		return w, errors.New("stale baseRevision; refresh design specification")
	}
	if updating && preserve {
		var old DesignSpec
		if err := readJSON(filepath.Join(root, ".codegraft", "design-spec.json"), &old); err != nil {
			return w, err
		}
		for _, d := range old.Directions {
			found := false
			for _, n := range spec.Directions {
				if n.ID == d.ID {
					found = true
				}
			}
			if !found && d.Proposal != nil && hasManualEdits(*d.Proposal) {
				return w, errors.New("cannot remove a manually edited direction")
			}
		}
		for i := range spec.Directions {
			for _, d := range old.Directions {
				if d.ID == spec.Directions[i].ID && d.Proposal != nil && spec.Directions[i].Proposal != nil {
					before := ScreensSpec{Screens: []ScreenSpec{*d.Proposal}}
					after := ScreensSpec{Screens: []ScreenSpec{*spec.Directions[i].Proposal}}
					if err := preserveScreenEdits(before, &after); err != nil {
						return w, err
					}
					spec.Directions[i].Proposal = &after.Screens[0]
				}
			}
		}
	}
	for i := range spec.Directions {
		d := &spec.Directions[i]
		if d.Proposal != nil {
			if d.Proposal.ID != "proposal" {
				return w, errors.New("direction proposal ID must be proposal")
			}
			d.Proposal.ResetElements = false
			if d.Proposal.Scene != nil {
				for _, n := range d.Proposal.Scene.Nodes {
					if n.Target != "" && n.Target != "proposal" {
						return w, errors.New("proposal targets must reference proposal")
					}
				}
			}
			if spec.Platform == "tui" && d.Proposal.Scene != nil {
				return w, errors.New("TUI uses terminal content, not a graphical scene")
			}
			if err := validateScene(d.Proposal.Scene, d.Proposal.Elements); err != nil {
				return w, err
			}
		}
	}
	spec.BaseRevision = ""
	if err := validateDesign(spec); err != nil {
		return Workflow{}, err
	}
	if err := prepareArtwork(root, &spec, nil); err != nil {
		return Workflow{}, err
	}
	if baseURL == "" {
		baseURL = "http://127.0.0.1:4173"
	}
	baseURL = strings.TrimRight(baseURL, "/")
	dir := filepath.Join(root, ".codegraft", "cards", "directions")
	if err := os.MkdirAll(dir, 0700); err != nil {
		return Workflow{}, err
	}
	directions := make([]map[string]any, 0, 3)
	for i, d := range spec.Directions {
		svg := renderDirection(spec, d, i)
		if err := atomicWrite(filepath.Join(dir, d.ID+".svg"), []byte(svg)); err != nil {
			return Workflow{}, err
		}
		if spec.Platform != "tui" {
			first := ScreenSpec{ID: "proposal", Title: spec.Title, Headline: spec.Summary, Primary: spec.PrimaryAction, Items: spec.Features, States: []string{"default", "empty", "error", "success"}}
			if d.Proposal != nil {
				first = *d.Proposal
			}
			if err := atomicWrite(filepath.Join(dir, d.ID+".html"), []byte(renderPrototype(spec, d, first, []ScreenSpec{first}, true))); err != nil {
				return Workflow{}, err
			}
		}
		direction := map[string]any{"id": d.ID, "title": d.Title, "description": d.Description, "tradeoff": d.Tradeoff, "preview": baseURL + "/.codegraft/cards/directions/" + d.ID + ".svg", "views": []any{}}
		if spec.Platform != "tui" {
			direction["url"] = baseURL + "/.codegraft/cards/directions/" + d.ID + ".html"
		}
		directions = append(directions, direction)
	}
	if err := AtomicJSON(filepath.Join(root, ".codegraft", "design-spec.json"), spec); err != nil {
		return Workflow{}, err
	}
	revision := 1
	if updating {
		revision = w.Revision + 1
	}
	session := map[string]any{"schema": "craft.review.v2", "projectId": spec.ProjectID, "title": spec.Title, "revision": fmt.Sprintf("r%d", revision), "mode": spec.Mode, "platform": spec.Platform, "directions": directions}
	if err := AtomicJSON(filepath.Join(root, ".craft", "session.json"), session); err != nil {
		return Workflow{}, err
	}
	var err error
	if !updating {
		w, err = NewWorkflow(root, spec.ProjectID, spec.Mode, spec.Platform)
		if err != nil {
			return w, err
		}
	}
	w.Revision = revision
	w.PendingComments = 0
	w.Stage = StageDirectionsReady
	w.record("directions.rendered")
	if err := saveWorkflow(root, w); err != nil {
		return w, err
	}
	_, err = ArchiveDesign(root)
	return w, err
}

func RenderScreens(root, specPath, baseURL string) (Workflow, error) {
	return renderScreens(root, specPath, baseURL, true)
}

func renderScreens(root, specPath, baseURL string, preserveEdits bool) (Workflow, error) {
	w, err := LoadWorkflow(root)
	if err != nil {
		return w, err
	}
	if w.SelectedDirection == "" || (w.Stage != StageDirectionSelected && w.Stage != StageChangesRequested && w.Stage != StageReviewing) {
		return w, errors.New("select a direction before rendering screens")
	}
	var design DesignSpec
	if err = readJSON(filepath.Join(root, ".codegraft", "design-spec.json"), &design); err != nil {
		return w, err
	}
	var screens ScreensSpec
	if err = readJSON(specPath, &screens); err != nil {
		return w, err
	}
	if screens.BaseRevision != "" && screens.BaseRevision != fmt.Sprintf("r%d", w.Revision) {
		return w, errors.New("stale baseRevision; read the current screen specification")
	}
	if screens.ReferenceIDs != nil {
		design.ReferenceIDs = screens.ReferenceIDs
		if err = validateDesign(design); err != nil {
			return w, err
		}
		for _, id := range screens.ReferenceIDs {
			var reference map[string]any
			if err = readJSON(filepath.Join(root, ".codegraft", "references", id+".json"), &reference); err != nil {
				return w, fmt.Errorf("unknown reference %s: %w", id, err)
			}
		}
	}
	if preserveEdits && (w.Stage == StageReviewing || w.Stage == StageChangesRequested) {
		var previous ScreensSpec
		if err = readJSON(filepath.Join(root, ".codegraft", "screen-spec.json"), &previous); err != nil {
			return w, err
		}
		if err = preserveScreenEdits(previous, &screens); err != nil {
			return w, err
		}
	}
	if preserveEdits && w.Stage == StageDirectionSelected && len(screens.Screens) > 0 {
		for _, d := range design.Directions {
			if d.ID == w.SelectedDirection && d.Proposal != nil && hasManualEdits(*d.Proposal) {
				prior := *d.Proposal
				prior.ID = screens.Screens[0].ID
				next := ScreensSpec{Screens: []ScreenSpec{screens.Screens[0]}}
				if err = preserveScreenEdits(ScreensSpec{Screens: []ScreenSpec{prior}}, &next); err != nil {
					return w, err
				}
				screens.Screens[0] = next.Screens[0]
			}
		}
	}
	screens.BaseRevision = ""
	for i := range screens.Screens {
		screens.Screens[i].ResetElements = false
	}
	if len(screens.Screens) == 0 || len(screens.Screens) > 24 {
		return w, errors.New("provide 1 to 24 screens")
	}
	seen := map[string]bool{}
	for _, screen := range screens.Screens {
		if err := validateScene(screen.Scene, screen.Elements); err != nil {
			return w, err
		}
		if design.Platform == "tui" && screen.Scene != nil {
			return w, errors.New("TUI requires native terminal content")
		}
		if !safeID.MatchString(screen.ID) || seen[screen.ID] || screen.Title == "" || len(screen.Items) > 8 || len(screen.States) > 8 || len(screen.Fields) > 12 {
			return w, errors.New("invalid or duplicate screen")
		}
		if design.Platform == "tui" && len(screen.Elements) > 0 {
			return w, errors.New("TUI edits must change native screen content; pixel properties are HTML-only")
		}
		for id, props := range screen.Elements {
			if err := validateProperties(id, props); err != nil {
				return w, err
			}
		}
		seen[screen.ID] = true
	}
	for _, screen := range screens.Screens {
		if screen.Scene != nil {
			for _, n := range screen.Scene.Nodes {
				if n.Target != "" && !seen[n.Target] {
					return w, errors.New("scene target must reference an existing screen")
				}
			}
		}
		if screen.Next != "" && !seen[screen.Next] {
			return w, errors.New("screen next must reference an existing screen")
		}
	}
	if err = prepareArtwork(root, &design, screens.Screens); err != nil {
		return w, err
	}
	if w.Stage == StageChangesRequested || w.Stage == StageReviewing {
		w.Revision++
	}
	w.PendingComments = 0
	w.Stage = StageReviewing
	w.record("screens.rendered")
	if baseURL == "" {
		baseURL = "http://127.0.0.1:4173"
	}
	baseURL = strings.TrimRight(baseURL, "/")
	var chosen DirectionSpec
	for _, d := range design.Directions {
		if d.ID == w.SelectedDirection {
			chosen = d
		}
	}
	dir := filepath.Join(root, ".codegraft", "cards", "screens", fmt.Sprintf("r%d", w.Revision))
	if err = os.MkdirAll(dir, 0700); err != nil {
		return w, err
	}
	views := make([]map[string]any, 0, len(screens.Screens))
	for i, screen := range screens.Screens {
		artifact := screen.ID + ".svg"
		view := map[string]any{"id": screen.ID, "title": screen.Title, "kind": screen.Kind, "states": screen.States, "surface": "card"}
		if design.Platform == "tui" {
			artifact = screen.ID + ".ansi"
			terminal := renderTUI(design, chosen, screen)
			if err = atomicWrite(filepath.Join(dir, artifact), []byte(terminal)); err != nil {
				return w, err
			}
			view["surface"] = "tui-card"
			view["textPreview"] = terminal
		} else if err = atomicWrite(filepath.Join(dir, artifact), []byte(renderScreen(design, chosen, screen, i))); err != nil {
			return w, err
		}
		view["preview"] = baseURL + "/.codegraft/cards/screens/" + fmt.Sprintf("r%d", w.Revision) + "/" + artifact
		if design.Platform != "tui" {
			if err = atomicWrite(filepath.Join(dir, screen.ID+".html"), []byte(renderPrototype(design, chosen, screen, screens.Screens, false))); err != nil {
				return w, err
			}
			view["url"] = baseURL + "/.codegraft/cards/screens/" + fmt.Sprintf("r%d", w.Revision) + "/" + screen.ID + ".html"
			view["surface"] = "browser"
			view["prototype"] = true
		}
		views = append(views, view)
	}
	if err = AtomicJSON(filepath.Join(root, ".codegraft", "design-spec.json"), design); err != nil {
		return w, err
	}
	if err = AtomicJSON(filepath.Join(root, ".codegraft", "screen-spec.json"), screens); err != nil {
		return w, err
	}
	var session map[string]any
	b, err := os.ReadFile(filepath.Join(root, ".craft", "session.json"))
	if err != nil || json.Unmarshal(b, &session) != nil {
		return w, errors.New("invalid review session")
	}
	session["revision"] = fmt.Sprintf("r%d", w.Revision)
	rawDirections, ok := session["directions"].([]any)
	if !ok {
		return w, errors.New("review session has no directions")
	}
	found := false
	for _, raw := range rawDirections {
		d, ok := raw.(map[string]any)
		if !ok {
			return w, errors.New("invalid direction in review session")
		}
		if d["id"] == w.SelectedDirection {
			d["views"] = views
			found = true
		}
	}
	if !found {
		return w, errors.New("selected direction is missing from review session")
	}
	if err = AtomicJSON(filepath.Join(root, ".craft", "session.json"), session); err != nil {
		return w, err
	}
	if err := saveWorkflow(root, w); err != nil {
		return w, err
	}
	_, err = ArchiveDesign(root)
	return w, err
}

func xml(v string) string { return html.EscapeString(strings.TrimSpace(v)) }

func renderDirection(s DesignSpec, d DirectionSpec, index int) string {
	if d.Proposal != nil && d.Proposal.Scene != nil {
		return renderSceneSVG(s, *d.Proposal)
	}
	if a := activeArtwork(s, d, ScreenSpec{}); a != nil {
		return renderArtworkSummary(s, d, ScreenSpec{Title: d.Title, Headline: s.Title, Description: s.Summary, Primary: s.PrimaryAction}, a)
	}
	accent := s.Brand.Accent
	palettes := [][3]string{{"#F6F1E8", "#19352D", accent}, {"#101817", "#E9F0E7", "#8CC7A1"}, {"#F2F0F7", "#27203E", "#7C65B8"}}
	p := palettes[index%len(palettes)]
	features := append([]string(nil), s.Features...)
	sort.Strings(features)
	for len(features) < 4 {
		features = append(features, "Próxima capacidad")
	}
	content := ""
	switch d.Archetype {
	case "focus":
		content = fmt.Sprintf(`<rect x="82" y="238" width="650" height="410" rx="28" fill="#fff" fill-opacity=".72"/><text x="126" y="310" class="label">HOY · PRIORIDAD</text><text x="126" y="384" class="hero">%s</text><text x="126" y="438" class="copy">%s</text><rect x="126" y="500" width="210" height="58" rx="18" fill="%s"/><text x="162" y="538" class="button">%s</text><rect x="790" y="238" width="480" height="180" rx="26" fill="#fff" fill-opacity=".68"/><text x="830" y="300" class="label">SIGUIENTE</text><text x="830" y="354" class="title">%s</text><rect x="790" y="446" width="480" height="202" rx="26" fill="#fff" fill-opacity=".5"/><text x="830" y="510" class="label">CONTEXTO</text><text x="830" y="564" class="title">%s</text>`, xml(s.Title), xml(s.Summary), p[2], xml(s.PrimaryAction), xml(features[0]), xml(features[1]))
	case "command":
		content = fmt.Sprintf(`<rect x="74" y="210" width="260" height="486" rx="24" fill="#fff" fill-opacity=".08"/><text x="112" y="270" class="label">ESPACIO</text><text x="112" y="324" class="title">%s</text><text x="112" y="402" class="copy">01  %s</text><text x="112" y="452" class="copy">02  %s</text><text x="112" y="502" class="copy">03  %s</text><rect x="374" y="210" width="896" height="142" rx="24" fill="#fff" fill-opacity=".09"/><text x="416" y="266" class="label">ESTADO DEL PRODUCTO</text><text x="416" y="322" class="metric">84%% listo</text><rect x="374" y="384" width="432" height="312" rx="24" fill="#fff" fill-opacity=".08"/><rect x="838" y="384" width="432" height="312" rx="24" fill="#fff" fill-opacity=".08"/><text x="416" y="454" class="label">TRABAJO ACTIVO</text><text x="416" y="516" class="title">%s</text><text x="880" y="454" class="label">SEÑAL</text><text x="880" y="516" class="title">%s</text>`, xml(s.Title), xml(features[0]), xml(features[1]), xml(features[2]), xml(s.PrimaryAction), xml(features[3]))
	default:
		content = fmt.Sprintf(`<path d="M170 330 C350 190 510 520 700 350 S1050 220 1210 390" fill="none" stroke="%s" stroke-width="5" stroke-dasharray="10 16"/><g><rect x="92" y="250" width="330" height="190" rx="34" fill="#fff"/><text x="132" y="310" class="label">DESCUBRIR</text><text x="132" y="370" class="title">%s</text></g><g><rect x="500" y="404" width="350" height="205" rx="34" fill="#fff"/><text x="542" y="468" class="label">CONSTRUIR</text><text x="542" y="530" class="title">%s</text></g><g><rect x="928" y="226" width="350" height="205" rx="34" fill="#fff"/><text x="970" y="290" class="label">VALIDAR</text><text x="970" y="352" class="title">%s</text></g>`, p[2], xml(features[0]), xml(features[1]), xml(features[2]))
	}
	return fmt.Sprintf(`<svg xmlns="http://www.w3.org/2000/svg" width="1360" height="820" viewBox="0 0 1360 820"><style>.eyebrow{font:700 13px system-ui;letter-spacing:3px}.hero{font:650 46px system-ui;letter-spacing:-2px}.title{font:600 25px system-ui}.metric{font:650 36px system-ui}.copy{font:400 17px system-ui}.label{font:700 12px system-ui;letter-spacing:2px;opacity:.62}.button{font:650 16px system-ui;fill:white}</style><rect width="1360" height="820" rx="36" fill="%s"/><g fill="%s"><text x="74" y="76" class="eyebrow">DIRECCIÓN 0%d · %s</text><text x="74" y="142" class="hero">%s</text>%s<text x="74" y="770" class="copy" opacity=".7">%s</text></g></svg>`, p[0], p[1], index+1, xml(s.Platform), xml(d.Title), content, xml(d.Tradeoff))
}

func renderScreen(s DesignSpec, d DirectionSpec, screen ScreenSpec, index int) string {
	if screen.Scene != nil {
		return renderSceneSVG(s, screen)
	}
	screen = effectiveScreenContent(screen)
	if a := activeArtwork(s, d, screen); a != nil {
		return renderArtworkSummary(s, d, screen, a)
	}
	w, h := 1360, 820
	frameX, frameY, frameW, frameH := 38, 36, 1284, 748
	if s.Platform == "mobile" {
		w, h, frameX, frameY, frameW, frameH = 520, 920, 58, 28, 404, 864
	}
	items := ""
	for i, item := range screen.Items {
		y := frameY + 310 + i*62
		items += fmt.Sprintf(`<rect x="%d" y="%d" width="%d" height="48" rx="14" fill="#fff" fill-opacity=".72"/><circle cx="%d" cy="%d" r="8" fill="%s"/><text x="%d" y="%d" class="item">%s</text>`, frameX+46, y, frameW-92, frameX+70, y+24, xml(s.Brand.Accent), frameX+94, y+30, xml(item))
	}
	states := strings.Join(screen.States, " · ")
	return fmt.Sprintf(`<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="0 0 %d %d"><style>.meta{font:700 11px system-ui;letter-spacing:2px;fill:#68706A}.brand{font:750 21px system-ui;fill:#1E2A25}.headline{font:620 38px system-ui;letter-spacing:-1.5px;fill:#1E2A25}.copy{font:400 16px system-ui;fill:#65706A}.item{font:550 15px system-ui;fill:#26332D}.action{font:650 15px system-ui;fill:white}</style><rect width="100%%" height="100%%" fill="#E9E6DE"/><rect x="%d" y="%d" width="%d" height="%d" rx="30" fill="#F9F7F1" stroke="#CED2CA"/><text x="%d" y="%d" class="brand">%s</text><text x="%d" y="%d" class="meta">%02d · %s · %s</text><line x1="%d" y1="%d" x2="%d" y2="%d" stroke="#D9DDD5"/><text x="%d" y="%d" class="meta">%s</text><text x="%d" y="%d" class="headline">%s</text><text x="%d" y="%d" class="copy">%s</text>%s<rect x="%d" y="%d" width="%d" height="54" rx="17" fill="%s"/><text x="%d" y="%d" class="action">%s</text><text x="%d" y="%d" class="meta">ESTADOS · %s</text></svg>`, w, h, w, h, frameX, frameY, frameW, frameH, frameX+44, frameY+62, xml(s.Title), frameX+frameW-330, frameY+62, index+1, xml(screen.Kind), xml(d.Title), frameX+38, frameY+88, frameX+frameW-38, frameY+88, frameX+46, frameY+138, xml(strings.ToUpper(screen.Title)), frameX+46, frameY+194, xml(screen.Headline), frameX+46, frameY+232, xml(screen.Description), items, frameX+46, frameY+frameH-116, min(250, frameW-92), xml(s.Brand.Accent), frameX+72, frameY+frameH-82, xml(screen.Primary), frameX+46, frameY+frameH-36, xml(states))
}

func renderTUI(s DesignSpec, d DirectionSpec, screen ScreenSpec) string {
	width := 84
	line := "+" + strings.Repeat("-", width-2) + "+\n"
	fit := func(v string) string {
		v = strings.TrimSpace(v)
		if len(v) > width-5 {
			v = v[:width-8] + "..."
		}
		return "| " + v + strings.Repeat(" ", width-3-len(v)) + "|\n"
	}
	var b strings.Builder
	b.WriteString("\x1b[2J\x1b[H\x1b[38;5;114m")
	b.WriteString(line)
	b.WriteString(fit(strings.ToUpper(s.Title) + "  /  " + d.Title))
	b.WriteString(line)
	b.WriteString("\x1b[0m")
	b.WriteString(fit(screen.Headline))
	b.WriteString(fit(screen.Description))
	b.WriteString(line)
	for i, item := range screen.Items {
		prefix := "  "
		if i == 0 {
			prefix = "> "
		}
		b.WriteString(fit(prefix + item))
	}
	b.WriteString(line)
	b.WriteString(fit("[Enter] " + screen.Primary + "   [Tab] siguiente   [Esc] volver"))
	b.WriteString(fit("Estados: " + strings.Join(screen.States, ", ")))
	b.WriteString(line)
	return b.String()
}

// RunTUIPreview is the executable counterpart of the ANSI cards. It keeps the
// input contract deliberately small so the same deterministic binary can be
// driven by a person, tmux, or an agent without generating application code.
func RunTUIPreview(root string, in io.Reader, out io.Writer) error {
	var design DesignSpec
	if err := readJSON(filepath.Join(root, ".codegraft", "design-spec.json"), &design); err != nil {
		return err
	}
	if design.Platform != "tui" {
		return errors.New("the selected project is not a TUI")
	}
	var screens ScreensSpec
	if err := readJSON(filepath.Join(root, ".codegraft", "screen-spec.json"), &screens); err != nil {
		return err
	}
	w, err := LoadWorkflow(root)
	if err != nil {
		return err
	}
	var direction DirectionSpec
	for _, candidate := range design.Directions {
		if candidate.ID == w.SelectedDirection {
			direction = candidate
			break
		}
	}
	if len(screens.Screens) == 0 || direction.ID == "" {
		return errors.New("render screens for a selected direction first")
	}
	reader := bufio.NewScanner(in)
	index := 0
	for {
		if _, err = io.WriteString(out, renderTUI(design, direction, screens.Screens[index])); err != nil {
			return err
		}
		if _, err = io.WriteString(out, "Command [n next, p previous, number, q quit]: "); err != nil {
			return err
		}
		if !reader.Scan() {
			return reader.Err()
		}
		command := strings.TrimSpace(reader.Text())
		switch command {
		case "q", "quit", "esc":
			return nil
		case "n", "next":
			index = (index + 1) % len(screens.Screens)
		case "p", "previous":
			index = (index - 1 + len(screens.Screens)) % len(screens.Screens)
		default:
			var selected int
			if _, scanErr := fmt.Sscanf(command, "%d", &selected); scanErr == nil && selected >= 1 && selected <= len(screens.Screens) {
				index = selected - 1
			}
		}
	}
}

func min(a, b int) int {
	if a < b {
		return a
	}
	return b
}
