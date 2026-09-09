package core

import (
	xmlenc "encoding/xml"
	"io"
	"path/filepath"
	"strings"
	"testing"
)

func TestProposalEditsSurviveAgentRegenerationAndRestore(t *testing.T) {
	root := t.TempDir()
	path := filepath.Join(root, "design.json")
	put(t, path, `{"projectId":"scene-test","title":"Studio","mode":"new","platform":"web","features":["Work"]}`)
	if _, err := Shape(root, path, ""); err != nil {
		t.Fatal(err)
	}
	original, err := ArchiveDesign(root)
	if err != nil {
		t.Fatal(err)
	}
	edit := filepath.Join(root, "edit.json")
	put(t, edit, `{"revision":"r1","directionId":"focus","changes":[{"viewId":"proposal","elementId":"headline","properties":{"text":"Human headline","x":123,"width":480}},{"viewId":"proposal","elementId":"visual","properties":{"hidden":true}}],"operations":[{"op":"add","viewId":"proposal","node":{"id":"user-note","type":"text","text":"Human note","style":{"x":20,"y":650}}}]}`)
	if _, err = EditDesign(root, edit, ""); err != nil {
		t.Fatal(err)
	}
	if err = ApplyReviewEvent(root, "feedback.submitted", "focus", 1); err != nil {
		t.Fatal(err)
	}
	var spec DesignSpec
	if err = readJSON(filepath.Join(root, ".codegraft", "design-spec.json"), &spec); err != nil {
		t.Fatal(err)
	}
	spec.BaseRevision = "r2"
	p := spec.Directions[0].Proposal
	// The agent sends fresh content, conflicting coordinates and omits a manually created node.
	p.Elements = map[string]ElementProperties{"headline": {X: ptr(5)}}
	p.Scene.Nodes = p.Scene.Nodes[:len(p.Scene.Nodes)-1]
	p.Scene.Nodes[2].Text = "Agent content"
	if err = AtomicJSON(path, spec); err != nil {
		t.Fatal(err)
	}
	w, err := Shape(root, path, "")
	if err != nil {
		t.Fatal(err)
	}
	if w.Revision != 3 || w.Stage != StageDirectionsReady {
		t.Fatalf("%+v", w)
	}
	if _, err = Shape(root, path, ""); err == nil {
		t.Fatal("accepted stale agent write")
	}
	var saved DesignSpec
	if err = readJSON(filepath.Join(root, ".codegraft", "design-spec.json"), &saved); err != nil {
		t.Fatal(err)
	}
	actual := saved.Directions[0].Proposal
	if value(actual.Elements["headline"].X, 0) != 123 || value(actual.Elements["headline"].Text, "") != "Human headline" || !value(actual.Elements["visual"].Hidden, false) {
		t.Fatal("manual properties overwritten")
	}
	found := false
	for _, n := range actual.Scene.Nodes {
		if n.ID == "user-note" && n.Manual {
			found = true
		}
	}
	if !found {
		t.Fatal("manual node deleted")
	}
	svg := renderSceneSVG(saved, *actual)
	if !strings.Contains(svg, "<text") || !strings.Contains(svg, "Human headline") {
		t.Fatal("export is not editable vector content")
	}
	d := xmlenc.NewDecoder(strings.NewReader(svg))
	for {
		_, e := d.Token()
		if e == io.EOF {
			break
		}
		if e != nil {
			t.Fatal(e)
		}
	}
	if _, err = RestoreArtifact(root, original.ID, "r3", ""); err != nil {
		t.Fatal(err)
	}
	saved = DesignSpec{}
	if err = readJSON(filepath.Join(root, ".codegraft", "design-spec.json"), &saved); err != nil {
		t.Fatal(err)
	}
	if hasManualEdits(*saved.Directions[0].Proposal) {
		t.Fatal("restore retained edits from another version")
	}
}

func TestSceneHierarchyAndManualIdentity(t *testing.T) {
	prior := ScreenSpec{ID: "home", Scene: &Scene{Width: 1000, Height: 800, Background: "#FFFFFF", Nodes: []SceneNode{
		{ID: "hero", Type: "group", Style: ElementProperties{X: ptr(30), Y: ptr(50)}},
		{ID: "heading", Type: "text", Parent: "hero", Text: "Hello"},
	}}, Elements: map[string]ElementProperties{"heading": {X: ptr(80)}}}
	next := ScreensSpec{Screens: []ScreenSpec{{ID: "home", Scene: &Scene{Width: 1000, Height: 800, Background: "#FFFFFF", Nodes: []SceneNode{{ID: "hero", Type: "group", Style: ElementProperties{X: ptr(800)}}}}}}}
	if err := preserveScreenEdits(ScreensSpec{Screens: []ScreenSpec{prior}}, &next); err != nil {
		t.Fatal(err)
	}
	s := next.Screens[0]
	if len(s.Scene.Nodes) != 2 || value(s.Scene.Nodes[0].Style.X, 0) != 30 || s.Scene.Nodes[1].Parent != "hero" {
		t.Fatal("edited node lost its coordinate system")
	}
	if err := preserveScreenEdits(ScreensSpec{Screens: []ScreenSpec{prior}}, &ScreensSpec{}); err == nil {
		t.Fatal("removed a manually edited screen")
	}
	if err := validateScene(s.Scene, s.Elements); err != nil {
		t.Fatal(err)
	}
	s.Scene.Nodes[0].Parent = "hero"
	if err := validateScene(s.Scene, s.Elements); err == nil {
		t.Fatal("accepted cyclic parent")
	}
	s.Scene.Nodes[0].Parent = ""
	s.Scene.Nodes[0].ID = "nav"
	if err := validateScene(s.Scene, nil); err == nil {
		t.Fatal("accepted a runtime-reserved ID")
	}
}

func TestSceneEscapesTextAndRejectsUnknownNodes(t *testing.T) {
	s := ScreenSpec{Scene: &Scene{Width: 1000, Height: 500, Background: "#FFFFFF", Nodes: []SceneNode{{ID: "heading", Type: "text", Text: `</script><img src=x onerror=alert(1)>`}}}}
	if err := validateScene(s.Scene, map[string]ElementProperties{"absent": {X: ptr(3)}}); err == nil {
		t.Fatal("accepted unknown element")
	}
	rendered := renderSceneHTML(DesignSpec{}, s)
	if strings.Contains(rendered, "<img src=x") || !strings.Contains(rendered, "&lt;img") {
		t.Fatal("unescaped text")
	}
	s.Scene.Nodes = append(s.Scene.Nodes, SceneNode{ID: "heading", Type: "text"})
	if err := validateScene(s.Scene, nil); err == nil {
		t.Fatal("duplicate node")
	}
}
