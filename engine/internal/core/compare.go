package core

import (
	"bytes"
	"encoding/json"
	"errors"
	"image"
	"image/color"
	_ "image/jpeg"
	"image/png"
	"os"
	"path/filepath"
	"time"
)

type VisualComparison struct {
	Schema         string  `json:"schema"`
	Approved       string  `json:"approved"`
	Actual         string  `json:"actual"`
	ApprovedHash   string  `json:"approvedSha256"`
	ActualHash     string  `json:"actualSha256"`
	Width          int     `json:"width"`
	Height         int     `json:"height"`
	ChangedPixels  int64   `json:"changedPixels"`
	ChangedPercent float64 `json:"changedPercent"`
	MeanDelta      float64 `json:"meanChannelDelta"`
	DiffArtifact   string  `json:"diffArtifact"`
	CreatedAt      string  `json:"createdAt"`
}

func decodeImage(path string) (image.Image, []byte, error) {
	b, err := os.ReadFile(path)
	if err != nil {
		return nil, nil, err
	}
	if len(b) == 0 || len(b) > 32<<20 {
		return nil, nil, errors.New("image is empty or exceeds 32 MiB")
	}
	im, _, err := image.Decode(bytes.NewReader(b))
	return im, b, err
}

func CompareVisual(root, approved, actual string) (VisualComparison, error) {
	var result VisualComparison
	a, ab, err := decodeImage(approved)
	if err != nil {
		return result, err
	}
	b, bb, err := decodeImage(actual)
	if err != nil {
		return result, err
	}
	if a.Bounds().Dx() != b.Bounds().Dx() || a.Bounds().Dy() != b.Bounds().Dy() {
		return result, errors.New("images must have the same dimensions and viewport")
	}
	w, h := a.Bounds().Dx(), a.Bounds().Dy()
	if int64(w)*int64(h) > 30_000_000 {
		return result, errors.New("image dimensions exceed comparison limit")
	}
	diff := image.NewRGBA(image.Rect(0, 0, w, h))
	var changed, sum int64
	for y := 0; y < h; y++ {
		for x := 0; x < w; x++ {
			ar, ag, abl, _ := a.At(a.Bounds().Min.X+x, a.Bounds().Min.Y+y).RGBA()
			br, bg, bbl, _ := b.At(b.Bounds().Min.X+x, b.Bounds().Min.Y+y).RGBA()
			dr, dg, db := abs8(ar, br), abs8(ag, bg), abs8(abl, bbl)
			delta := int64(dr) + int64(dg) + int64(db)
			sum += delta
			if delta > 18 {
				changed++
				diff.Set(x, y, color.RGBA{R: uint8(min(255, int(delta))), G: 54, B: 72, A: 255})
			} else {
				diff.Set(x, y, color.RGBA{R: 235, G: 235, B: 230, A: 255})
			}
		}
	}
	id := ID()
	rel := filepath.ToSlash(filepath.Join(".codegraft", "evidence", "comparisons", id+".png"))
	path := filepath.Join(root, rel)
	var encoded bytes.Buffer
	if err = png.Encode(&encoded, diff); err != nil {
		return result, err
	}
	if err = atomicWrite(path, encoded.Bytes()); err != nil {
		return result, err
	}
	result = VisualComparison{Schema: "codegraft.visual-comparison.v1", Approved: approved, Actual: actual, ApprovedHash: hash(ab), ActualHash: hash(bb), Width: w, Height: h, ChangedPixels: changed, ChangedPercent: float64(changed) * 100 / float64(w*h), MeanDelta: float64(sum) / float64(w*h*3), DiffArtifact: rel, CreatedAt: time.Now().UTC().Format(time.RFC3339Nano)}
	if err = AtomicJSON(filepath.Join(root, ".codegraft", "evidence", "comparisons", id+".json"), result); err != nil {
		return result, err
	}
	return result, nil
}

func abs8(a, b uint32) uint16 {
	aa, bb := int64(a>>8), int64(b>>8)
	if aa > bb {
		return uint16(aa - bb)
	}
	return uint16(bb - aa)
}

func comparisonJSON(v VisualComparison) ([]byte, error) { return json.Marshal(v) }
