package core

import (
	"image"
	"image/color"
	"image/png"
	"os"
	"path/filepath"
	"testing"
)

func TestReferenceImportValidatesImageAndExtractsPalette(t *testing.T) {
	root := t.TempDir()
	img := image.NewRGBA(image.Rect(0, 0, 32, 32))
	for y := 0; y < 32; y++ {
		for x := 0; x < 32; x++ {
			img.Set(x, y, color.RGBA{R: 180, G: 84, B: 48, A: 255})
		}
	}
	file, err := os.Create(filepath.Join(root, "reference.png"))
	if err != nil {
		t.Fatal(err)
	}
	if err = png.Encode(file, img); err != nil {
		t.Fatal(err)
	}
	file.Close()
	spec := filepath.Join(root, "reference.json")
	if err = AtomicJSON(spec, ReferenceInput{Path: "reference.png", Title: "Palette", SourceURL: "https://example.com/design"}); err != nil {
		t.Fatal(err)
	}
	a, err := AddReference(root, spec)
	if err != nil {
		t.Fatal(err)
	}
	b, err := AddReference(root, spec)
	if err != nil {
		t.Fatal(err)
	}
	if a["id"] != b["id"] {
		t.Fatal("reference is not content addressed")
	}
	if len(a["palette"].([]string)) != 1 {
		t.Fatal("palette extraction failed")
	}

	designPath := filepath.Join(root, "design.json")
	put(t, designPath, `{"projectId":"reference-notice","title":"References","mode":"new","platform":"web","features":["Work"]}`)
	if _, err = Shape(root, designPath, ""); err != nil {
		t.Fatal(err)
	}
	if err = AtomicJSON(spec, ReferenceInput{Path: "reference.png", Title: "Palette", Notify: true, Revision: "r1"}); err != nil {
		t.Fatal(err)
	}
	if _, err = AddReference(root, spec); err != nil {
		t.Fatal(err)
	}
	if _, err = AddReference(root, spec); err != nil {
		t.Fatal(err)
	}
	events, err := filepath.Glob(filepath.Join(root, ".craft", "events", "*.json"))
	if err != nil || len(events) != 1 {
		t.Fatalf("duplicate reference notification: %v %v", events, err)
	}
	if err = AtomicJSON(spec, ReferenceInput{Path: "reference.png", Notify: true, Revision: "r0"}); err != nil {
		t.Fatal(err)
	}
	if _, err = AddReference(root, spec); err == nil {
		t.Fatal("accepted stale reference notification")
	}
	if err = os.WriteFile(filepath.Join(root, "bad.png"), []byte("not an image"), 0600); err != nil {
		t.Fatal(err)
	}
	_ = AtomicJSON(spec, ReferenceInput{Path: "bad.png"})
	if _, err = AddReference(root, spec); err == nil {
		t.Fatal("accepted invalid image")
	}
}

func TestScreenRegenerationPreservesEditsAndReferenceProvenance(t *testing.T) {
	root := t.TempDir()
	designPath := filepath.Join(root, "design.json")
	put(t, designPath, `{"projectId":"continuity","title":"Continuity","mode":"new","platform":"web","features":["Work"]}`)
	if _, err := Shape(root, designPath, ""); err != nil {
		t.Fatal(err)
	}
	if _, err := SelectDirection(root, "focus"); err != nil {
		t.Fatal(err)
	}
	screenPath := filepath.Join(root, "screens.json")
	put(t, screenPath, `{"screens":[{"id":"home","title":"Home","headline":"Original","items":["First"],"elements":{"headline":{"text":"Human title","fontSize":32},"item-0":{"text":"Human item"}}}]}`)
	if _, err := RenderScreens(root, screenPath, ""); err != nil {
		t.Fatal(err)
	}
	put(t, screenPath, `{"baseRevision":"r1","screens":[{"id":"home","title":"Home","headline":"Agent title","items":["First"],"description":"New content","elements":{"headline":{"padding":12}}}]}`)
	if _, err := RenderScreens(root, screenPath, ""); err != nil {
		t.Fatal(err)
	}
	var saved ScreensSpec
	if err := readJSON(filepath.Join(root, ".codegraft", "screen-spec.json"), &saved); err != nil {
		t.Fatal(err)
	}
	p := saved.Screens[0].Elements["headline"]
	if p.Text == nil || *p.Text != "Human title" || p.FontSize == nil || *p.FontSize != 32 || p.Padding == nil || *p.Padding != 12 {
		t.Fatalf("lost manual edits: %+v", p)
	}
	if _, err := RenderScreens(root, screenPath, ""); err == nil {
		t.Fatal("accepted stale baseRevision")
	}
	put(t, screenPath, `{"baseRevision":"r2","screens":[{"id":"home","title":"Home","items":["Different item"]}]}`)
	if _, err := RenderScreens(root, screenPath, ""); err == nil {
		t.Fatal("silently moved an indexed edit to a different item")
	}
	put(t, screenPath, `{"baseRevision":"r2","referenceIds":["aaaaaaaaaaaaaaaaaaaaaaaa"],"screens":[{"id":"home","title":"Home","resetElements":true,"items":["Different item"]}]}`)
	if _, err := RenderScreens(root, screenPath, ""); err == nil {
		t.Fatal("accepted a missing reference")
	}
	if err := AtomicJSON(filepath.Join(root, ".codegraft", "references", "aaaaaaaaaaaaaaaaaaaaaaaa.json"), map[string]any{"id": "aaaaaaaaaaaaaaaaaaaaaaaa"}); err != nil {
		t.Fatal(err)
	}
	if _, err := RenderScreens(root, screenPath, ""); err != nil {
		t.Fatal(err)
	}
	saved = ScreensSpec{}
	if err := readJSON(filepath.Join(root, ".codegraft", "screen-spec.json"), &saved); err != nil {
		t.Fatal(err)
	}
	if len(saved.Screens[0].Elements) != 0 || saved.Screens[0].ResetElements {
		t.Fatal("explicit reset was not consumed")
	}
	var design DesignSpec
	if err := readJSON(filepath.Join(root, ".codegraft", "design-spec.json"), &design); err != nil {
		t.Fatal(err)
	}
	if len(design.ReferenceIDs) != 1 {
		t.Fatal("reference provenance not saved")
	}
}
