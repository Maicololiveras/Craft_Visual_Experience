package core

import (
	"encoding/json"
	"errors"
	"fmt"
	"html"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"unicode/utf8"
)

// Scene is an open, bounded vector document. Coordinates are relative to parent groups.
type Scene struct {
	Width      int         `json:"width"`
	Height     int         `json:"height"`
	Background string      `json:"background"`
	Nodes      []SceneNode `json:"nodes"`
}
type SceneNode struct {
	ID          string            `json:"id"`
	Parent      string            `json:"parent,omitempty"`
	Name        string            `json:"name"`
	Type        string            `json:"type"`
	Text        string            `json:"text,omitempty"`
	Style       ElementProperties `json:"style"`
	ReferenceID string            `json:"referenceId,omitempty"`
	Target      string            `json:"target,omitempty"`
	Manual      bool              `json:"manual,omitempty"`
}
type SceneOperation struct {
	Op     string    `json:"op"`
	ViewID string    `json:"viewId"`
	Node   SceneNode `json:"node"`
}

func ptr[T any](v T) *T { return &v }
func value[T any](p *T, fallback T) T {
	if p != nil {
		return *p
	}
	return fallback
}
func sceneProperties(n SceneNode, s ScreenSpec) ElementProperties {
	return mergeProperties(n.Style, s.Elements[n.ID])
}
func validateScene(scene *Scene, elements map[string]ElementProperties) error {
	if scene == nil {
		return nil
	}
	if scene.Width < 240 || scene.Width > 3840 || scene.Height < 160 || scene.Height > 8000 || !safeColor.MatchString(scene.Background) || len(scene.Nodes) > 240 {
		return errors.New("scene requires width 240–3840, height 160–8000, hex background and at most 240 nodes")
	}
	nodes := map[string]SceneNode{}
	for _, n := range scene.Nodes {
		if n.ID == "nav" || n.ID == "drawing" || n.ID == "dialog" || n.ID == "form" || n.ID == "cancel" || n.ID == "notice" || !safeID.MatchString(n.ID) || nodes[n.ID].ID != "" || len(n.Name) > 120 || len(n.Text) > 4000 {
			return errors.New("invalid or duplicate scene node")
		}
		switch n.Type {
		case "group", "text", "rect", "ellipse", "image", "button", "input":
		default:
			return errors.New("unknown scene node type")
		}
		if err := validateProperties(n.ID, n.Style); err != nil {
			return err
		}
		if n.Type == "image" && (!artifactID.MatchString(n.ReferenceID) || strings.TrimSpace(n.Text) == "") {
			return errors.New("image node requires referenceId and alt text")
		}
		nodes[n.ID] = n
	}
	for _, n := range scene.Nodes {
		seen := map[string]bool{n.ID: true}
		parent := n.Parent
		for depth := 0; parent != ""; depth++ {
			p, ok := nodes[parent]
			if !ok || p.Type != "group" || seen[parent] || depth > 12 {
				return errors.New("scene hierarchy must use existing groups without cycles; maximum depth 12")
			}
			seen[parent] = true
			parent = p.Parent
		}
	}
	for id, p := range elements {
		if err := validateProperties(id, p); err != nil {
			return err
		}
		if _, ok := nodes[id]; !ok {
			return fmt.Errorf("unknown scene element %s", id)
		}
	}
	return nil
}
func defaultProposal(s DesignSpec, d DirectionSpec) ScreenSpec {
	p := ScreenSpec{ID: "proposal", Title: d.Title, Headline: s.Summary, Primary: s.PrimaryAction, Items: s.Features, States: []string{"default", "empty", "error", "success"}}
	bg, ink, paper, font := "#F6F0E4", "#30251C", "#E8DACA", "Georgia"
	if d.Archetype == "command" {
		bg, ink, paper, font = "#111D20", "#F6F3E9", "#24393D", "monospace"
	}
	if d.Archetype == "canvas" {
		bg, ink, paper, font = "#F9DC6B", "#572827", "#FFF4D8", "sans-serif"
	}
	width := 1200
	if s.Platform == "mobile" {
		width = 390
	}
	margin := 48
	if width < 500 {
		margin = 24
	}
	textWidth := width - margin*2
	scene := &Scene{Width: width, Height: 1000, Background: bg}
	add := func(id, kind, text string, x, y, w, h, size int, fill, color string) {
		scene.Nodes = append(scene.Nodes, SceneNode{ID: id, Name: id, Type: kind, Text: text, Style: ElementProperties{X: ptr(x), Y: ptr(y), Width: ptr(w), Height: ptr(h), FontSize: ptr(size), Background: ptr(fill), Color: ptr(color), FontFamily: ptr(font)}})
	}
	add("brand", "text", s.Title, margin, 28, textWidth, 38, 22, "", ink)
	add("eyebrow", "text", "DISEÑO / "+d.Title, margin, 115, textWidth, 30, 12, "", ink)
	heading := s.Summary
	if heading == "" {
		heading = s.Title
	}
	heroWidth := textWidth
	if width > 700 {
		heroWidth = width/2 - 48
	}
	add("headline", "text", heading, margin, 170, heroWidth, 200, 48, "", ink)
	add("description", "text", d.Description, margin, 390, heroWidth, 90, 18, "", ink)
	add("primary", "button", s.PrimaryAction, margin, 500, min(230, heroWidth), 54, 16, ink, bg)
	add("visual", "rect", "Composición visual", width/2+30, 150, width/2-78, 410, 16, paper, ink)
	if width < 700 {
		scene.Nodes[len(scene.Nodes)-1].Style.Hidden = ptr(true)
	}
	a := activeArtwork(s, d, p)
	if a != nil {
		n := &scene.Nodes[len(scene.Nodes)-1]
		n.ID = "artwork"
		n.Type = "image"
		n.Text = a.Alt
		n.ReferenceID = a.ReferenceID
	}
	if d.Archetype == "command" && width > 700 {
		scene.Nodes[1].Style.Y = ptr(96)
		scene.Nodes[2].Style.FontSize = ptr(42)
		scene.Nodes[3].Style.Y = ptr(350)
		scene.Nodes[4].Style.Y = ptr(460)
	}
	if d.Archetype == "canvas" && width > 700 {
		scene.Nodes[2].Style.FontSize = ptr(60)
		scene.Nodes[2].Style.Width = ptr(650)
		scene.Nodes[5].Style.X = ptr(780)
		scene.Nodes[5].Style.Width = ptr(330)
		scene.Nodes[5].Style.Height = ptr(330)
		scene.Nodes[5].Style.Radius = ptr(64)
	}
	y := 640
	for i, text := range s.Features {
		col := i % 2
		row := i / 2
		w := (textWidth - 32) / 2
		x := margin + col*(w+32)
		if width < 700 {
			col = 0
			row = i
			w = textWidth
			x = margin
		}
		add(fmt.Sprintf("item-%d", i), "text", text, x, y+row*104, w, 80, 24, "", ink)
	}
	scene.Height = max(1000, y+((len(s.Features)+1)/2)*104+80)
	if width < 700 {
		scene.Height = y + len(s.Features)*104 + 80
	}
	// Defaults differ in information structure, not just palette. Agents can replace
	// these starters with product-specific scenes without rewriting renderer code.
	if width > 700 && d.Archetype == "command" {
		for i := range scene.Nodes {
			n := &scene.Nodes[i]
			switch n.ID {
			case "eyebrow":
				n.Style.X = ptr(288)
				n.Style.Y = ptr(96)
			case "headline":
				n.Style.X = ptr(288)
				n.Style.Y = ptr(140)
				n.Style.Width = ptr(850)
				n.Style.Height = ptr(170)
			case "description":
				n.Style.X = ptr(288)
				n.Style.Y = ptr(330)
				n.Style.Width = ptr(850)
			case "primary":
				n.Style.X = ptr(288)
				n.Style.Y = ptr(430)
			case "visual", "artwork":
				n.Style.X = ptr(288)
				n.Style.Y = ptr(520)
				n.Style.Width = ptr(864)
				n.Style.Height = ptr(260)
			default:
				if strings.HasPrefix(n.ID, "item-") {
					n.Style.X = ptr(288 + (i-6)%2*440)
					n.Style.Y = ptr(820 + (i-6)/2*104)
					n.Style.Width = ptr(420)
				}
			}
		}
		scene.Nodes = append(scene.Nodes, SceneNode{ID: "navigation", Type: "group", Name: "Navegación", Style: ElementProperties{X: ptr(24), Y: ptr(96), Width: ptr(216), Height: ptr(800), Background: ptr(paper)}})
		for i, feature := range s.Features {
			scene.Nodes = append(scene.Nodes, SceneNode{ID: fmt.Sprintf("nav-%d", i), Parent: "navigation", Name: fmt.Sprintf("Entrada %d", i+1), Type: "text", Text: feature, Style: ElementProperties{X: ptr(20), Y: ptr(28 + i*76), Width: ptr(176), Height: ptr(60), FontSize: ptr(16), Color: ptr(ink), FontFamily: ptr(font)}})
		}
		scene.Height = max(1100, 900+((len(s.Features)+1)/2)*104)
	}
	if width > 700 && d.Archetype == "canvas" {
		for i := range scene.Nodes {
			n := &scene.Nodes[i]
			if n.ID == "visual" {
				n.Type = "ellipse"
			}
			if strings.HasPrefix(n.ID, "item-") {
				idx := i - 6
				n.Style.X = ptr(margin + idx%3*376)
				n.Style.Y = ptr(640 + idx/3*200)
				n.Style.Width = ptr(352)
				n.Style.Height = ptr(172)
				n.Style.Padding = ptr(20)
				n.Style.Background = ptr(paper)
				n.Style.Radius = ptr(12)
			}
		}
		scene.Height = max(1000, 720+((len(s.Features)+2)/3)*200)
	}
	p.Scene = scene
	return p
}
func sceneText(text string, width, size int) []string {
	maxChars := max(1, int(float64(width)/float64(max(size, 8))/.56))
	var lines []string
	for _, paragraph := range strings.Split(text, "\n") {
		line := ""
		for _, word := range strings.Fields(paragraph) {
			if utf8.RuneCountInString(line)+utf8.RuneCountInString(word)+1 > maxChars && line != "" {
				lines = append(lines, line)
				line = ""
			}
			if line != "" {
				line += " "
			}
			line += word
		}
		lines = append(lines, line)
	}
	return lines
}
func renderSceneSVG(s DesignSpec, screen ScreenSpec) string {
	scene := screen.Scene
	if scene == nil {
		return ""
	}
	var out strings.Builder
	fmt.Fprintf(&out, `<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="0 0 %d %d" id="sceneRoot"><rect width="100%%" height="100%%" fill="%s"/>`, scene.Width, scene.Height, scene.Width, scene.Height, scene.Background)
	var draw func(string)
	draw = func(parent string) {
		nodes := []SceneNode{}
		for _, n := range scene.Nodes {
			if n.Parent == parent {
				nodes = append(nodes, n)
			}
		}
		sort.SliceStable(nodes, func(i, j int) bool {
			return value(sceneProperties(nodes[i], screen).Order, 0) < value(sceneProperties(nodes[j], screen).Order, 0)
		})
		for _, n := range nodes {
			p := sceneProperties(n, screen)
			x, y, w, h := value(p.X, 0), value(p.Y, 0), value(p.Width, 200), value(p.Height, 60)
			size := value(p.FontSize, 20)
			color := value(p.Color, "#22382E")
			fill := value(p.Background, "")
			font := value(p.FontFamily, "sans-serif")
			opacity := float64(value(p.Opacity, 100)) / 100
			hidden := ""
			if value(p.Hidden, false) {
				hidden = ` display="none"`
			}
			role := ""
			if n.Type == "button" {
				role = ` role="button" tabindex="0"`
			}
			if n.ID == "headline" {
				role = ` role="heading" aria-level="1"`
			}
			text := value(p.Text, n.Text)
			fmt.Fprintf(&out, `<g id="%s" data-craft-id="%s" data-node-type="%s" data-parent="%s" data-target="%s" transform="translate(%d %d)" opacity="%.2f" style="font-size:%dpx" aria-label="%s"%s%s>`, n.ID, n.ID, n.Type, n.Parent, xml(n.Target), x, y, opacity, size, xml(text), role, hidden)
			if n.Type != "ellipse" && (fill != "" || n.Type == "rect" || n.Type == "group" || n.Type == "button" || n.Type == "input") {
				if fill == "" {
					fill = "transparent"
				}
				fmt.Fprintf(&out, `<rect class="node-bg" width="%d" height="%d" rx="%d" fill="%s"/>`, w, h, value(p.Radius, 0), xml(fill))
			}
			if n.Type == "ellipse" {
				if fill == "" {
					fill = color
				}
				fmt.Fprintf(&out, `<ellipse cx="%d" cy="%d" rx="%d" ry="%d" fill="%s"/>`, w/2, h/2, w/2, h/2, xml(fill))
			}
			if n.Type == "image" {
				fmt.Fprintf(&out, `<image href="%s" width="%d" height="%d" preserveAspectRatio="xMidYMid slice"><title>%s</title></image>`, s.artworkData[n.ReferenceID], w, h, xml(text))
			}
			if n.Type == "text" || n.Type == "button" || n.Type == "input" {
				pad := value(p.Padding, 0)

				fmt.Fprintf(&out, `<text class="node-text" fill="%s" font-family="%s" font-size="%d" font-weight="%d">`, xml(color), xml(font), size, value(p.FontWeight, 400))
				for i, line := range sceneText(text, w-pad*2, size) {
					fmt.Fprintf(&out, `<tspan x="%d" y="%d">%s</tspan>`, pad, pad+size+i*(size+size/4), html.EscapeString(line))
				}
				out.WriteString(`</text>`)
			}
			if n.Type == "group" {
				draw(n.ID)
			}
			out.WriteString(`</g>`)
		}
	}
	draw("")
	out.WriteString(`</svg>`)
	return out.String()
}
func renderScenePrototype(design DesignSpec, direction DirectionSpec, screen ScreenSpec, screens []ScreenSpec, bundle bool) string {
	// Runtime needs only this document, not all alternative proposals repeated in every file.
	design.Directions = nil
	direction.Proposal = nil
	markup := map[string]string{}
	for _, s := range screens {
		if s.Scene != nil {
			markup[s.ID] = renderSceneHTML(design, s)
		}
	}
	data, _ := json.Marshal(map[string]any{"design": design, "direction": direction, "screen": screen, "screens": screens, "bundle": bundle, "scene": true, "markup": markup})
	script, _ := prototypeAssets.ReadFile("scene-client.js")
	return `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>` + xml(screen.Title) + `</title><style>body{margin:0;font:15px system-ui;background:#eee}#nav{display:flex;gap:16px;padding:12px;background:#fff}a{color:#22382e}#sceneRoot{transform-origin:0 0;touch-action:none}#drawing{position:relative;overflow:hidden}#sceneRoot [data-craft-id]{cursor:default}body[data-craft-mode=edit] [data-craft-id]{cursor:move}body[data-craft-mode=comment] [data-craft-id]{cursor:crosshair}[data-node-type=button]{cursor:pointer!important}.selected-anchor{outline:2px solid #227aff;outline-offset:2px}#resizeHandle{position:absolute;width:14px;height:14px;border:2px solid white;background:#227aff;cursor:nwse-resize;z-index:2147483647;touch-action:none}#drawing{overflow:auto}dialog{border:1px solid #ddd;border-radius:12px;padding:24px}input,button{font:inherit;padding:10px}#notice{padding:12px}#inlineText{position:fixed;z-index:10;padding:8px;border:2px solid #227aff;background:white;min-width:200px}</style><nav id="nav" aria-label="Vistas"></nav><main id="drawing" aria-label="Prototipo interactivo"></main><p id="notice" role="status"></p><dialog id="dialog"><form id="form"><label>Nombre<input name="name" required></label><button>Guardar</button><button type="button" id="cancel">Cancelar</button></form></dialog><script>
const spec=` + string(data) + `;` + "\n" + string(script) + `</script></html>`
}

func renderSceneHTML(s DesignSpec, screen ScreenSpec) string {
	scene := screen.Scene
	var out strings.Builder
	fmt.Fprintf(&out, `<div id="sceneRoot" style="position:relative;width:%dpx;height:%dpx;background:%s">`, scene.Width, scene.Height, scene.Background)
	var draw func(string)
	draw = func(parent string) {
		for _, n := range scene.Nodes {
			if n.Parent != parent {
				continue
			}
			p := sceneProperties(n, screen)
			text := value(p.Text, n.Text)
			tag := "div"
			switch n.Type {
			case "text":
				tag = "p"
				if n.ID == "headline" {
					tag = "h1"
				}
			case "button":
				tag = "button"
			case "image":
				tag = "img"
			case "input":
				tag = "input"
			}
			hidden := ""
			if value(p.Hidden, false) {
				hidden = "display:none;"
			}
			radius := value(p.Radius, 0)
			if n.Type == "ellipse" {
				radius = 4000
			}
			fill := value(p.Background, "transparent")
			if fill == "" {
				fill = "transparent"
			}
			fmt.Fprintf(&out, `<%s id="%s" data-craft-id="%s" data-node-type="%s" data-target="%s" style="position:absolute;box-sizing:border-box;margin:0;border:0;left:%dpx;top:%dpx;width:%dpx;height:%dpx;padding:%dpx;border-radius:%dpx;background:%s;color:%s;font-family:%s;font-size:%dpx;font-weight:%d;line-height:1.25;opacity:%.2f;z-index:%d;text-align:left;white-space:pre-wrap;overflow-wrap:anywhere;object-fit:cover;%s"`, tag, n.ID, n.ID, n.Type, xml(n.Target), value(p.X, 0), value(p.Y, 0), value(p.Width, 200), value(p.Height, 60), value(p.Padding, 0), radius, xml(fill), xml(value(p.Color, "#22382E")), xml(value(p.FontFamily, "sans-serif")), value(p.FontSize, 20), value(p.FontWeight, 400), float64(value(p.Opacity, 100))/100, value(p.Order, 0), hidden)
			if n.Type == "image" {
				fmt.Fprintf(&out, ` src="%s" alt="%s">`, s.artworkData[n.ReferenceID], xml(text))
			} else if n.Type == "input" {
				fmt.Fprintf(&out, ` aria-label="%s" placeholder="%s">`, xml(text), xml(text))
			} else {
				out.WriteString(">")
				if n.Type == "group" {
					draw(n.ID)
				} else if n.Type == "text" || n.Type == "button" {
					out.WriteString(html.EscapeString(text))
				}
				fmt.Fprintf(&out, "</%s>", tag)
			}
		}
	}
	draw("")
	out.WriteString("</div>")
	return out.String()
}

func sceneArtwork(s ScreenSpec) []*Artwork {
	var result []*Artwork
	if s.Scene != nil {
		for _, n := range s.Scene.Nodes {
			if n.Type == "image" {
				result = append(result, &Artwork{ReferenceID: n.ReferenceID, Alt: n.Text, Hidden: value(sceneProperties(n, s).Hidden, false)})
			}
		}
	}
	return result
}
func preserveScene(prior ScreenSpec, next *ScreenSpec) error {
	if prior.Scene == nil {
		return nil
	}
	if next.Scene == nil {
		b, _ := json.Marshal(prior.Scene)
		json.Unmarshal(b, &next.Scene)
	}
	index := map[string]int{}
	for i, n := range next.Scene.Nodes {
		index[n.ID] = i
	}
	old := map[string]SceneNode{}
	for _, n := range prior.Scene.Nodes {
		old[n.ID] = n
	}
	var keep func(string) error
	keep = func(id string) error {
		n, ok := old[id]
		if !ok {
			return nil
		}
		if n.Parent != "" {
			if err := keep(n.Parent); err != nil {
				return err
			}
		}
		if i, ok := index[id]; ok {
			if next.Scene.Nodes[i].Type != n.Type {
				return fmt.Errorf("manually edited node %s changed type", id)
			}
			if n.Manual {
				next.Scene.Nodes[i] = n
			} else {
				next.Scene.Nodes[i].Parent = n.Parent
				if n.Type == "group" {
					next.Scene.Nodes[i].Style.X = n.Style.X
					next.Scene.Nodes[i].Style.Y = n.Style.Y
					next.Scene.Nodes[i].Style.Width = n.Style.Width
					next.Scene.Nodes[i].Style.Height = n.Style.Height
				}
			}
		} else {
			index[id] = len(next.Scene.Nodes)
			next.Scene.Nodes = append(next.Scene.Nodes, n)
		}
		return nil
	}
	for _, n := range prior.Scene.Nodes {
		_, edited := prior.Elements[n.ID]
		if edited || n.Manual {
			if n.Type == "group" {
				for _, child := range prior.Scene.Nodes {
					parent := child.Parent
					for parent != "" {
						if parent == n.ID {
							if err := keep(child.ID); err != nil {
								return err
							}
							break
						}
						parent = old[parent].Parent
					}
				}
			}
			if err := keep(n.ID); err != nil {
				return err
			}
		}
	}
	return nil
}
func applySceneEdits(screens *ScreensSpec, req EditRequest) error {
	if len(req.Changes)+len(req.Operations) < 1 || len(req.Changes)+len(req.Operations) > 24 {
		return errors.New("provide 1–24 edits")
	}
	lookup := func(id string) *ScreenSpec {
		for i := range screens.Screens {
			if screens.Screens[i].ID == id {
				return &screens.Screens[i]
			}
		}
		return nil
	}
	for _, op := range req.Operations {
		s := lookup(op.ViewID)
		if s == nil || s.Scene == nil || op.Op != "add" {
			return errors.New("add requires a scene view")
		}
		for _, n := range s.Scene.Nodes {
			if n.ID == op.Node.ID {
				return errors.New("node ID already exists")
			}
		}
		op.Node.Manual = true
		s.Scene.Nodes = append(s.Scene.Nodes, op.Node)
	}
	for _, change := range req.Changes {
		s := lookup(change.ViewID)
		if s == nil {
			return errors.New("unknown view")
		}
		if err := validateProperties(change.ElementID, change.Properties); err != nil {
			return err
		}
		exists := false
		if s.Scene != nil {
			for _, n := range s.Scene.Nodes {
				if n.ID == change.ElementID {
					exists = true
				}
			}
		} else {
			exists = elementID.MatchString(change.ElementID)
			for _, prefix := range []string{"item-", "field-"} {
				if strings.HasPrefix(change.ElementID, prefix) {
					var i int
					fmt.Sscanf(change.ElementID, prefix+"%d", &i)
					limit := len(s.Items)
					if prefix == "field-" {
						limit = max(1, len(s.Fields))
					}
					exists = i < limit
				}
			}
		}
		if !exists {
			return errors.New("element no longer exists")
		}
		if s.Elements == nil {
			s.Elements = map[string]ElementProperties{}
		}
		s.Elements[change.ElementID] = mergeProperties(s.Elements[change.ElementID], change.Properties)
	}
	for _, s := range screens.Screens {
		if err := validateScene(s.Scene, s.Elements); err != nil {
			return err
		}
	}
	return nil
}
func editProposal(root string, req EditRequest, baseURL string, w Workflow) (Workflow, error) {
	var design DesignSpec
	if err := readJSON(filepath.Join(root, ".codegraft", "design-spec.json"), &design); err != nil {
		return w, err
	}
	found := false
	for i := range design.Directions {
		d := &design.Directions[i]
		if d.ID == req.DirectionID && d.Proposal != nil {
			found = true
			screens := ScreensSpec{Screens: []ScreenSpec{*d.Proposal}}
			if err := applySceneEdits(&screens, req); err != nil {
				return w, err
			}
			d.Proposal = &screens.Screens[0]
		}
	}
	if !found {
		return w, errors.New("proposal not found")
	}
	if _, err := ArchiveDesign(root); err != nil {
		return w, err
	}
	design.BaseRevision = req.Revision
	temp := filepath.Join(root, ".codegraft", ".proposal-"+ID()+".json")
	if err := AtomicJSON(temp, design); err != nil {
		return w, err
	}
	defer os.Remove(temp)
	next, err := shape(root, temp, baseURL, false)
	if err != nil {
		return next, err
	}
	_, err = persistEvent(root, map[string]any{"id": ID(), "kind": "design.edited", "projectId": w.ProjectID, "revision": fmt.Sprintf("r%d", next.Revision), "previousRevision": req.Revision, "directionId": req.DirectionID, "author": "user", "changes": req.Changes, "operations": req.Operations})
	return next, err
}
