package core

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"image"
	"image/color"
	"image/jpeg"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"
)

// Artwork points to an imported or generated image, never to a remote URL.
type Artwork struct {
	Hidden      bool   `json:"hidden,omitempty"`
	ReferenceID string `json:"referenceId"`
	Alt         string `json:"alt"`
	Layout      string `json:"layout,omitempty"` // banner, split, illustration
}
type ImageRequest struct {
	Prompt    string `json:"prompt"`
	Model     string `json:"model,omitempty"`
	Width     int    `json:"width,omitempty"`
	Height    int    `json:"height,omitempty"`
	Seed      uint32 `json:"seed,omitempty"`
	CacheOnly bool   `json:"cacheOnly,omitempty"`
}

func ImageStatus() map[string]any {
	return map[string]any{"provider": "pollinations", "configured": os.Getenv("POLLINATIONS_API_KEY") != "", "generationEnabled": os.Getenv("CRAFT_IMAGE_GENERATION") == "1", "cacheFirst": true, "billing": "Provider Pollen credits; generation is not guaranteed free", "localImport": "craft_assets add_reference"}
}
func GenerateImage(root, specPath string) (map[string]any, error) {
	var spec ImageRequest
	if err := readJSON(specPath, &spec); err != nil {
		return nil, err
	}
	return generateImage(root, spec, &http.Client{Timeout: 110 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return errors.New("image provider redirect rejected") }}, "https://gen.pollinations.ai", os.Getenv("POLLINATIONS_API_KEY"), os.Getenv("CRAFT_IMAGE_GENERATION") == "1")
}
func generateImage(root string, spec ImageRequest, client *http.Client, endpoint, key string, enabled bool) (map[string]any, error) {
	spec.Prompt = strings.TrimSpace(spec.Prompt)
	if spec.Prompt == "" || len(spec.Prompt) > 4000 {
		return nil, errors.New("provide an image prompt of 1–4000 bytes")
	}
	if spec.Model == "" {
		spec.Model = "black-forest-labs/flux.1-schnell"
	}
	if len(spec.Model) > 120 || strings.ContainsAny(spec.Model, "\r\n") {
		return nil, errors.New("invalid image model")
	}
	if spec.Width == 0 {
		spec.Width = 1024
	}
	if spec.Height == 0 {
		spec.Height = 768
	}
	if spec.Width < 256 || spec.Width > 1536 || spec.Height < 256 || spec.Height > 1536 {
		return nil, errors.New("image dimensions must be 256–1536")
	}
	cacheOnly := spec.CacheOnly
	spec.CacheOnly = false
	canonical, _ := json.Marshal(map[string]any{"provider": "pollinations", "version": 1, "request": spec})
	cacheKey := hash(canonical)
	cacheFile := filepath.Join(root, ".codegraft", "image-cache", cacheKey+".json")
	var saved map[string]any
	if err := readJSON(cacheFile, &saved); err == nil {
		id, _ := saved["referenceId"].(string)
		if _, _, err := readReferenceImage(root, id); err == nil {
			saved["cached"] = true
			return saved, nil
		}
	} else if !errors.Is(err, os.ErrNotExist) {
		return nil, err
	}
	if cacheOnly {
		return nil, errors.New("image is not cached; no generation request was sent")
	}
	if !enabled || key == "" {
		return nil, errors.New("uncached generation requires POLLINATIONS_API_KEY and CRAFT_IMAGE_GENERATION=1 in the MCP environment; alternatively import an existing image")
	}
	lock := filepath.Join(root, ".codegraft", "image-cache", cacheKey+".lock")
	if err := os.MkdirAll(filepath.Dir(lock), 0700); err != nil {
		return nil, err
	}
	f, err := os.OpenFile(lock, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0600)
	if err != nil {
		return nil, errors.New("image generation is already in progress; if the process crashed, remove its stale .lock after verifying it stopped")
	}
	f.Close()
	defer os.Remove(lock)
	// Another process may have completed between our cache lookup and lock acquisition.
	if err := readJSON(cacheFile, &saved); err == nil {
		if id, ok := saved["referenceId"].(string); ok {
			if _, _, err := readReferenceImage(root, id); err == nil {
				saved["cached"] = true
				return saved, nil
			}
		}
	}
	q := url.Values{"model": {spec.Model}, "width": {strconv.Itoa(spec.Width)}, "height": {strconv.Itoa(spec.Height)}, "seed": {strconv.FormatUint(uint64(spec.Seed), 10)}}
	ctx, cancel := context.WithTimeout(context.Background(), 105*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint+"/image/"+url.PathEscape(spec.Prompt)+"?"+q.Encode(), nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Authorization", "Bearer "+key)
	req.Header.Set("Accept", "image/png, image/jpeg")
	resp, err := client.Do(req)
	if err != nil {
		return nil, errors.New("image provider request failed; no automatic retry was sent")
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("image provider returned HTTP %d; check credentials, credits or model availability", resp.StatusCode)
	}
	data, err := io.ReadAll(io.LimitReader(resp.Body, (8<<20)+1))
	if err != nil {
		return nil, errors.New("image response could not be read")
	}
	if len(data) > 8<<20 {
		return nil, errors.New("generated image exceeds 8 MiB")
	}
	dir := filepath.Join(root, ".codegraft", ".mcp-tmp")
	if err = os.MkdirAll(dir, 0700); err != nil {
		return nil, err
	}
	imageFile := filepath.Join(dir, ID()+".image")
	inputFile := imageFile + ".json"
	if err = atomicWrite(imageFile, data); err != nil {
		return nil, err
	}
	defer os.Remove(imageFile)
	defer os.Remove(inputFile)
	absolute, err := filepath.Abs(imageFile)
	if err != nil {
		return nil, err
	}
	if err = AtomicJSON(inputFile, ReferenceInput{Path: absolute, Title: "Generated artwork", Notes: spec.Prompt[:min(len(spec.Prompt), 2000)], SourceURL: "https://pollinations.ai"}); err != nil {
		return nil, err
	}
	reference, err := AddReference(root, inputFile)
	if err != nil {
		return nil, err
	}
	result := map[string]any{"referenceId": reference["id"], "path": reference["path"], "sha256": reference["sha256"], "width": reference["width"], "height": reference["height"], "provider": "pollinations", "model": spec.Model, "seed": spec.Seed, "requestHash": cacheKey, "cached": false}
	if err = AtomicJSON(cacheFile, result); err != nil {
		return nil, err
	}
	return result, nil
}

func readReferenceImage(root, id string) ([]byte, map[string]any, error) {
	if !artifactID.MatchString(id) {
		return nil, nil, errors.New("invalid artwork referenceId")
	}
	var ref map[string]any
	if err := readJSON(filepath.Join(root, ".codegraft", "references", id+".json"), &ref); err != nil {
		return nil, nil, err
	}
	name, _ := ref["path"].(string)
	if name != ".codegraft/cards/references/"+id+".png" && name != ".codegraft/cards/references/"+id+".jpg" {
		return nil, nil, errors.New("invalid artwork path")
	}
	base, err := filepath.EvalSymlinks(root)
	if err != nil {
		return nil, nil, err
	}
	base, err = filepath.Abs(base)
	if err != nil {
		return nil, nil, err
	}
	file, err := filepath.EvalSymlinks(filepath.Join(base, filepath.FromSlash(name)))
	if err != nil {
		return nil, nil, err
	}
	if !within(base, file) {
		return nil, nil, errors.New("artwork escaped project")
	}
	info, err := os.Stat(file)
	if err != nil {
		return nil, nil, err
	}
	if info.Size() > 8<<20 {
		return nil, nil, errors.New("artwork exceeds 8 MiB")
	}
	data, err := os.ReadFile(file)
	if err != nil {
		return nil, nil, err
	}
	if ref["sha256"] != hash(data) {
		return nil, nil, errors.New("artwork content changed; import it again")
	}
	return data, ref, nil
}
func prepareArtwork(root string, design *DesignSpec, screens []ScreenSpec) error {
	placements := []*Artwork{design.Artwork}
	for _, d := range design.Directions {
		placements = append(placements, d.Artwork)
		if d.Proposal != nil {
			placements = append(placements, sceneArtwork(*d.Proposal)...)
		}
	}
	for _, s := range screens {
		placements = append(placements, s.Artwork)
		placements = append(placements, sceneArtwork(s)...)
	}
	design.artworkData = map[string]string{}
	for _, a := range placements {
		if a == nil || a.Hidden {
			continue
		}
		if design.Platform == "tui" {
			return errors.New("TUI uses native terminal content; raster artwork is for graphical previews")
		}
		if len(a.Alt) > 500 || strings.TrimSpace(a.Alt) == "" {
			return errors.New("artwork needs descriptive alt text of at most 500 bytes")
		}
		if a.Layout != "" && a.Layout != "banner" && a.Layout != "split" && a.Layout != "illustration" {
			return errors.New("artwork layout must be banner, split or illustration")
		}
		if _, ok := design.artworkData[a.ReferenceID]; ok {
			continue
		}
		if len(design.artworkData) >= 6 {
			return errors.New("at most six distinct artwork images per design")
		}
		data, _, err := readReferenceImage(root, a.ReferenceID)
		if err != nil {
			return err
		}
		derivative := filepath.Join(root, ".codegraft", "cards", "artwork", a.ReferenceID+"-v1.jpg")
		jpg, err := os.ReadFile(derivative)
		if errors.Is(err, os.ErrNotExist) {
			jpg, err = artworkJPEG(data)
			if err == nil {
				err = atomicWrite(derivative, jpg)
			}
		}
		if err != nil {
			return err
		}
		if len(jpg) > 700_000 {
			return errors.New("artwork derivative exceeds budget")
		}
		design.artworkData[a.ReferenceID] = "data:image/jpeg;base64," + base64.StdEncoding.EncodeToString(jpg)
	}
	return nil
}

// Bilinear downsampling keeps the browser bundle small; original bytes remain intact.
func artworkJPEG(data []byte) ([]byte, error) {
	cfg, _, err := image.DecodeConfig(bytes.NewReader(data))
	if err != nil {
		return nil, err
	}
	if int64(cfg.Width)*int64(cfg.Height) > 20_000_000 {
		return nil, errors.New("artwork exceeds 20 megapixels")
	}
	src, _, err := image.Decode(bytes.NewReader(data))
	if err != nil {
		return nil, err
	}
	w, h := cfg.Width, cfg.Height
	if w > 1200 {
		h = h * 1200 / w
		w = 1200
	}
	if h > 900 {
		w = w * 900 / h
		h = 900
	}
	w = max(1, w)
	h = max(1, h)
	dst := image.NewRGBA(image.Rect(0, 0, w, h))
	bounds := src.Bounds()
	for y := 0; y < h; y++ {
		fy := float64(y) * float64(cfg.Height-1) / float64(max(1, h-1))
		y0 := int(fy)
		dy := fy - float64(y0)
		for x := 0; x < w; x++ {
			fx := float64(x) * float64(cfg.Width-1) / float64(max(1, w-1))
			x0 := int(fx)
			dx := fx - float64(x0)
			var values [3]float64
			for j := 0; j < 2; j++ {
				for i := 0; i < 2; i++ {
					weight := (1 - dx) * (1 - dy)
					if i == 1 {
						weight = dx * (1 - dy)
					}
					if j == 1 {
						weight = (1 - dx) * dy
						if i == 1 {
							weight = dx * dy
						}
					}
					r, g, b, a := src.At(bounds.Min.X+min(x0+i, cfg.Width-1), bounds.Min.Y+min(y0+j, cfg.Height-1)).RGBA()
					for c, v := range []uint32{r, g, b} {
						values[c] += float64(v+65535-a) / 257 * weight
					}
				}
			}
			dst.SetRGBA(x, y, color.RGBA{uint8(values[0] + .5), uint8(values[1] + .5), uint8(values[2] + .5), 255})
		}
	}
	var out bytes.Buffer
	err = jpeg.Encode(&out, dst, &jpeg.Options{Quality: 82})
	return out.Bytes(), err
}
func activeArtwork(design DesignSpec, direction DirectionSpec, screen ScreenSpec) *Artwork {
	a := screen.Artwork
	if a == nil {
		a = direction.Artwork
	}
	if a == nil {
		a = design.Artwork
	}
	if a != nil && a.Hidden {
		return nil
	}
	return a
}

func renderArtworkSummary(s DesignSpec, d DirectionSpec, screen ScreenSpec, a *Artwork) string {
	bg, ink, paper := "#F6F1E8", "#19352D", "#FFFFFF"
	if d.Archetype == "command" {
		bg, ink, paper = "#101817", "#E9F0E7", "#1B2925"
	}
	if d.Archetype == "canvas" {
		bg, ink, paper = "#F2F0F7", "#27203E", "#FFFFFF"
	}
	imageX, textX := 740, 74
	if d.Archetype == "canvas" {
		imageX, textX = 74, 710
	}
	title := []rune(screen.Headline)
	if len(title) > 24 {
		title = append(title[:23], '…')
	}
	description := []rune(screen.Description)
	if len(description) > 52 {
		description = append(description[:51], '…')
	}
	return fmt.Sprintf(`<svg xmlns="http://www.w3.org/2000/svg" width="1360" height="820" viewBox="0 0 1360 820"><defs><clipPath id="art"><rect x="%d" y="210" width="546" height="492" rx="28"/></clipPath></defs><rect width="1360" height="820" rx="36" fill="%s"/><g fill="%s" font-family="system-ui"><text x="74" y="80" font-size="14" letter-spacing="3">%s · %s</text><text x="74" y="145" font-size="34" font-weight="650">%s</text><rect x="%d" y="210" width="546" height="492" rx="28" fill="%s"/><image href="%s" x="%d" y="210" width="546" height="492" preserveAspectRatio="xMidYMid slice" clip-path="url(#art)"/><text x="%d" y="322" font-size="13" letter-spacing="2">%s</text><text x="%d" y="393" font-size="39" font-weight="650">%s</text><text x="%d" y="447" font-size="16">%s</text><rect x="%d" y="510" width="240" height="58" rx="16" fill="%s"/><text x="%d" y="547" fill="white" font-size="16" font-weight="600">%s</text><text x="74" y="768" font-size="15">%s</text></g></svg>`, imageX, bg, ink, xml(s.Platform), xml(s.Title), xml(screen.Title), imageX, paper, s.artworkData[a.ReferenceID], imageX, textX, xml(d.Title), textX, xml(string(title)), textX, xml(string(description)), textX, xml(s.Brand.Accent), textX+24, xml(screen.Primary), xml(d.Tradeoff))
}
