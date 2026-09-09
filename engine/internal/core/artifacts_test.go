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
	if err = os.WriteFile(filepath.Join(root, "bad.png"), []byte("not an image"), 0600); err != nil {
		t.Fatal(err)
	}
	_ = AtomicJSON(spec, ReferenceInput{Path: "bad.png"})
	if _, err = AddReference(root, spec); err == nil {
		t.Fatal("accepted invalid image")
	}
}
