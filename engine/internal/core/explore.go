package core

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io/fs"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"time"
)

type Source struct {
	Path    string   `json:"path"`
	Hash    string   `json:"sha256"`
	Surface string   `json:"surface"`
	Symbols []string `json:"symbols,omitempty"`
	Tokens  []string `json:"tokens,omitempty"`
}
type Inventory struct {
	Schema      string   `json:"schema"`
	GeneratedAt string   `json:"generatedAt"`
	Root        string   `json:"root"`
	Files       []Source `json:"files"`
	Skipped     []string `json:"skipped,omitempty"`
	Reused      int      `json:"reused"`
	DurationMS  int64    `json:"durationMs"`
}

var excluded = map[string]bool{".git": true, ".craft": true, ".codegraft": true, "node_modules": true, "dist": true, "build": true, "target": true, "bin": true, "obj": true, ".venv": true, "vendor": true, "__pycache__": true}
var allowed = map[string]bool{".go": true, ".rs": true, ".cs": true, ".xaml": true, ".tsx": true, ".jsx": true, ".ts": true, ".js": true, ".mjs": true, ".html": true, ".css": true, ".scss": true, ".vue": true, ".svelte": true, ".swift": true, ".kt": true, ".dart": true, ".py": true, ".csproj": true}
var symbols = regexp.MustCompile(`(?m)(?:class|func|function|struct|interface|enum)\s+([A-Za-z_][A-Za-z0-9_]{1,90})|(?:x:Name|x:Key|data-testid|id)=["']([^"'\r\n]{1,90})["']`)
var tokens = regexp.MustCompile(`(?m)--[a-zA-Z][a-zA-Z0-9-]*\s*:\s*[^;\r\n]{1,90}|(?:StaticResource|DynamicResource)\s+[A-Za-z0-9_.-]+`)

func sourceAllowed(path string) bool {
	for _, p := range strings.Split(filepath.ToSlash(path), "/") {
		if excluded[p] || strings.HasPrefix(p, ".env") || strings.Contains(strings.ToLower(p), "secret") || strings.Contains(strings.ToLower(p), "credential") {
			return false
		}
	}
	base := filepath.Base(path)
	return allowed[strings.ToLower(filepath.Ext(path))] || base == "package.json" || base == "go.mod" || base == "Cargo.toml" || base == "AGENTS.md"
}
func sourceList(root string) ([]string, error) {
	cmd := exec.Command("git", "-C", root, "ls-files", "-z", "--cached", "--others", "--exclude-standard")
	raw, err := cmd.Output()
	if err == nil {
		var paths []string
		for _, p := range bytes.Split(raw, []byte{0}) {
			if len(p) > 0 && sourceAllowed(string(p)) {
				paths = append(paths, string(p))
			}
		}
		sort.Strings(paths)
		return paths, nil
	}
	var paths []string
	err = filepath.WalkDir(root, func(path string, d fs.DirEntry, e error) error {
		if e != nil {
			return e
		}
		if d.IsDir() {
			if path != root && (excluded[d.Name()] || strings.HasPrefix(d.Name(), ".")) {
				return filepath.SkipDir
			}
			return nil
		}
		rel, _ := filepath.Rel(root, path)
		if sourceAllowed(rel) {
			paths = append(paths, rel)
		}
		return nil
	})
	sort.Strings(paths)
	return paths, err
}
func inferSurface(path string, b []byte) string {
	text := strings.ToLower(string(b))
	ext := strings.ToLower(filepath.Ext(path))
	switch {
	case ext == ".xaml" || strings.Contains(text, "usewpf"):
		return "desktop-wpf"
	case ext == ".swift":
		return "apple-ui"
	case ext == ".kt" || ext == ".dart":
		return "mobile"
	case strings.Contains(text, "bubbletea") || strings.Contains(text, "ratatui") || strings.Contains(text, "textual.app") || strings.Contains(text, "curses") || strings.Contains(text, "ink") && ext == ".tsx":
		return "tui-candidate"
	case ext == ".html" || ext == ".tsx" || ext == ".jsx" || ext == ".vue" || ext == ".svelte" || ext == ".css" || ext == ".scss":
		return "web-ui"
	default:
		return "source"
	}
}
func hash(b []byte) string { s := sha256.Sum256(b); return hex.EncodeToString(s[:]) }
func AtomicJSON(path string, v any) error {
	b, e := json.MarshalIndent(v, "", "  ")
	if e != nil {
		return e
	}
	return atomicWrite(path, append(b, '\n'))
}
func atomicWrite(path string, b []byte) error {
	if e := os.MkdirAll(filepath.Dir(path), 0700); e != nil {
		return e
	}
	f, e := os.CreateTemp(filepath.Dir(path), ".pending-*")
	if e != nil {
		return e
	}
	defer os.Remove(f.Name())
	if _, e = f.Write(b); e == nil {
		e = f.Sync()
	}
	ce := f.Close()
	if e != nil {
		return e
	}
	if ce != nil {
		return ce
	}
	return os.Rename(f.Name(), path)
}
func Explore(root string) (Inventory, error) {
	start := time.Now()
	root, e := filepath.Abs(root)
	if e != nil {
		return Inventory{}, e
	}
	root, e = filepath.EvalSymlinks(root)
	if e != nil {
		return Inventory{}, e
	}
	var previous Inventory
	if b, e := os.ReadFile(filepath.Join(root, ".codegraft", "project.json")); e == nil {
		_ = json.Unmarshal(b, &previous)
	}
	cache := map[string]Source{}
	for _, f := range previous.Files {
		cache[f.Path] = f
	}
	paths, e := sourceList(root)
	if e != nil {
		return Inventory{}, e
	}
	out := Inventory{Schema: "codegraft.project.v1", Root: ".", GeneratedAt: time.Now().UTC().Format(time.RFC3339), Files: []Source{}}
	for _, p := range paths {
		full := filepath.Join(root, p)
		info, e := os.Lstat(full)
		if e != nil || !info.Mode().IsRegular() || info.Size() > 2<<20 {
			out.Skipped = append(out.Skipped, p)
			continue
		}
		real, e := filepath.EvalSymlinks(full)
		if e != nil || !within(root, real) {
			out.Skipped = append(out.Skipped, p)
			continue
		}
		b, e := os.ReadFile(full)
		if e != nil {
			return out, e
		}
		if bytes.IndexByte(b, 0) >= 0 {
			out.Skipped = append(out.Skipped, p)
			continue
		}
		h := hash(b)
		if old, ok := cache[p]; ok && old.Hash == h {
			out.Files = append(out.Files, old)
			out.Reused++
			continue
		}
		s := Source{Path: filepath.ToSlash(p), Hash: h, Surface: inferSurface(p, b)}
		for _, match := range symbols.FindAllSubmatch(b, 80) {
			for _, g := range match[1:] {
				if len(g) > 0 {
					s.Symbols = append(s.Symbols, string(g))
				}
			}
		}
		for _, t := range tokens.FindAll(b, 80) {
			s.Tokens = append(s.Tokens, string(t))
		}
		out.Files = append(out.Files, s)
	}
	out.DurationMS = time.Since(start).Milliseconds()
	dir := filepath.Join(root, ".codegraft")
	if e = os.MkdirAll(dir, 0700); e != nil {
		return out, e
	}
	if e = AtomicJSON(filepath.Join(dir, "project.json"), out); e != nil {
		return out, e
	}
	baseline := filepath.Join(dir, "baseline.json")
	if _, e = os.Stat(baseline); os.IsNotExist(e) {
		if e = AtomicJSON(baseline, out); e != nil {
			return out, e
		}
	}
	var doc strings.Builder
	fmt.Fprintf(&doc, "# Exploración de %s\n\nGenerado: %s. %d archivos, %d resultados reutilizados, %d ms.\n\n", filepath.Base(root), out.GeneratedAt, len(out.Files), out.Reused, out.DurationMS)
	doc.WriteString("Inventario estático orientativo. Los símbolos y candidatos de plataforma no prueban cómo se renderiza la aplicación: confirmar con código y captura real. No se ejecutaron scripts del proyecto.\n\n## Preservar lo existente\n\nReutilizar componentes, tokens, navegación y convenciones registrados. Agregar solamente el alcance solicitado. Validar una vista afectada y una vecina. Mantener notas manuales en `NOTES.md`; este archivo se regenera. `baseline.json` conserva la primera exploración.\n\n## Archivos y puntos de extensión\n\n| Archivo | Superficie candidata | Símbolos / anclas |\n|---|---|---|\n")
	clean := func(s string) string { return strings.NewReplacer("|", "\\|", "\n", " ", "`", "'").Replace(s) }
	for _, s := range out.Files {
		fmt.Fprintf(&doc, "| %s | %s | %s |\n", clean(s.Path), s.Surface, clean(strings.Join(s.Symbols, ", ")))
	}
	doc.WriteString("\n## Tokens encontrados\n\n")
	for _, s := range out.Files {
		if len(s.Tokens) > 0 {
			fmt.Fprintf(&doc, "- %s: %s\n", clean(s.Path), clean(strings.Join(s.Tokens, "; ")))
		}
	}
	fmt.Fprintf(&doc, "\n## Cobertura\n\n%d archivos omitidos por tamaño, tipo o enlace. No incluye carpetas de dependencias, secretos ni archivos ignorados por Git. No garantiza una reconstrucción visual exacta: completar con el adaptador real de la superficie.\n", len(out.Skipped))
	return out, atomicWrite(filepath.Join(dir, "PROJECT.md"), []byte(doc.String()))
}
func within(root, path string) bool {
	r, e := filepath.Rel(root, path)
	return e == nil && r != ".." && !strings.HasPrefix(r, ".."+string(filepath.Separator)) && !filepath.IsAbs(r)
}
func CheckScope(root string, allowedPaths []string) ([]string, error) {
	b, e := os.ReadFile(filepath.Join(root, ".codegraft", "baseline.json"))
	if e != nil {
		return nil, e
	}
	var old Inventory
	if e = json.Unmarshal(b, &old); e != nil {
		return nil, e
	}
	now, e := Explore(root)
	if e != nil {
		return nil, e
	}
	before := map[string]string{}
	for _, s := range old.Files {
		before[s.Path] = s.Hash
	}
	changed := map[string]bool{}
	for _, s := range now.Files {
		if before[s.Path] != s.Hash {
			changed[s.Path] = true
		}
		delete(before, s.Path)
	}
	for p := range before {
		changed[p] = true
	}
	allow := map[string]bool{}
	for _, p := range allowedPaths {
		allow[filepath.ToSlash(filepath.Clean(p))] = true
	}
	var outside []string
	for p := range changed {
		if !allow[p] {
			outside = append(outside, p)
		}
	}
	sort.Strings(outside)
	return outside, nil
}
