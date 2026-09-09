package core

import (
	"crypto/rand"
	"encoding/binary"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/url"
	"os"
	"path/filepath"
	"reflect"
	"regexp"
	"strings"
	"time"
)

const MaxMessage = 800000

var uuidPattern = regexp.MustCompile(`^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$`)

func ID() string {
	var b [16]byte
	_, e := rand.Read(b[:])
	if e != nil {
		panic(e)
	}
	h := hex.EncodeToString(b[:])
	return h[:8] + "-" + h[8:12] + "-" + h[12:16] + "-" + h[16:20] + "-" + h[20:]
}

type View struct {
	Surface     string `json:"surface,omitempty"`
	Target      string `json:"target,omitempty"`
	Preview     string `json:"preview,omitempty"`
	TextPreview string `json:"textPreview,omitempty"`
	ID          string `json:"id"`
	Title       string `json:"title"`
	URL         string `json:"url,omitempty"`
}
type Direction struct {
	URL   string `json:"url,omitempty"`
	ID    string `json:"id"`
	Title string `json:"title"`
	Views []View `json:"views"`
}
type Session struct {
	ProjectID  string      `json:"projectId"`
	Revision   string      `json:"revision"`
	Directions []Direction `json:"directions"`
}
type Finding struct {
	ContentHash  string `json:"contentSha256"`
	TextPreview  string `json:"textPreview,omitempty"`
	Preview      string `json:"preview,omitempty"`
	ID           string `json:"id"`
	ProjectID    string `json:"projectId"`
	Revision     string `json:"revision"`
	DirectionID  string `json:"directionId"`
	ViewID       string `json:"viewId"`
	Text         string `json:"text"`
	Evidence     string `json:"evidence"`
	EvidenceHash string `json:"evidenceSha256"`
	Author       string `json:"author"`
	Status       string `json:"status"`
	CreatedAt    string `json:"createdAt"`
}

func loadSession(root string) (Session, map[string]any, error) {
	var s Session
	var raw map[string]any
	b, e := os.ReadFile(filepath.Join(root, ".craft", "session.json"))
	if e != nil {
		return s, raw, e
	}
	if len(b) > MaxMessage {
		return s, raw, errors.New("sesión demasiado grande")
	}
	if e = json.Unmarshal(b, &s); e != nil {
		return s, raw, e
	}
	e = json.Unmarshal(b, &raw)
	return s, raw, e
}
func validView(s Session, direction, view string) bool {
	for _, d := range s.Directions {
		if d.ID == direction {
			if view == "proposal" && d.URL != "" {
				return true
			}
			for _, v := range d.Views {
				if v.ID == view {
					return true
				}
			}
		}
	}
	return false
}
func findingHash(f Finding) string {
	b, _ := json.Marshal(map[string]string{"id": f.ID, "projectId": f.ProjectID, "revision": f.Revision, "directionId": f.DirectionID, "viewId": f.ViewID, "text": f.Text, "evidence": f.Evidence, "evidenceSha256": f.EvidenceHash, "author": f.Author, "createdAt": f.CreatedAt})
	return hash(b)
}
func Findings(root string) ([]Finding, error) {
	result := []Finding{}
	paths, e := filepath.Glob(filepath.Join(root, ".codegraft", "findings", "*.json"))
	if e != nil {
		return nil, e
	}
	for _, p := range paths {
		var f Finding
		b, e := os.ReadFile(p)
		if e != nil {
			return nil, e
		}
		if e = json.Unmarshal(b, &f); e != nil {
			return nil, e
		}
		f.ContentHash = findingHash(f)
		result = append(result, f)
	}
	return result, nil
}
func AddFinding(root, direction, view, text, evidence string) (Finding, error) {
	s, _, e := loadSession(root)
	if e != nil {
		return Finding{}, e
	}
	if !validView(s, direction, view) {
		return Finding{}, errors.New("vista no registrada en la sesión")
	}
	if len(strings.TrimSpace(text)) == 0 || len(text) > 4000 {
		return Finding{}, errors.New("texto inválido")
	}
	base, e := filepath.Abs(filepath.Join(root, ".codegraft", "evidence"))
	if e != nil {
		return Finding{}, e
	}
	base, e = filepath.EvalSymlinks(base)
	if e != nil {
		return Finding{}, e
	}
	path, e := filepath.EvalSymlinks(filepath.Join(root, evidence))
	if e != nil {
		return Finding{}, e
	}
	path, e = filepath.Abs(path)
	if e != nil || !within(base, path) {
		return Finding{}, errors.New("la evidencia debe estar dentro de .codegraft/evidence")
	}
	b, e := os.ReadFile(path)
	if e != nil {
		return Finding{}, e
	}
	if len(b) == 0 || len(b) > 32<<20 {
		return Finding{}, errors.New("evidencia vacía o demasiado grande")
	}
	f := Finding{ID: ID(), ProjectID: s.ProjectID, Revision: s.Revision, DirectionID: direction, ViewID: view, Text: strings.TrimSpace(text), Evidence: filepath.ToSlash(evidence), EvidenceHash: hash(b), Author: "agent", Status: "proposed", CreatedAt: time.Now().UTC().Format(time.RFC3339Nano)}
	f.ContentHash = findingHash(f)
	return f, AtomicJSON(filepath.Join(root, ".codegraft", "findings", f.ID+".json"), f)
}
func stringField(m map[string]any, k string) string { v, _ := m[k].(string); return v }
func persistEvent(root string, event map[string]any) (map[string]any, error) {
	canonical, _ := json.Marshal(event)
	var normalized map[string]any
	if err := json.Unmarshal(canonical, &normalized); err != nil {
		return nil, err
	}
	event = normalized
	id := stringField(event, "id")
	if !uuidPattern.MatchString(id) {
		return nil, errors.New("ID inválido")
	}
	path := filepath.Join(root, ".craft", "events", id+".json")
	if b, e := os.ReadFile(path); e == nil {
		var old map[string]any
		if e = json.Unmarshal(b, &old); e != nil {
			return nil, e
		}
		delete(old, "receivedAt")
		if !reflect.DeepEqual(old, event) {
			return nil, errors.New("ID reutilizado con contenido distinto")
		}
		return map[string]any{"ok": true, "id": id, "delivery": "persisted", "duplicate": true}, nil
	}
	record := map[string]any{}
	for k, v := range event {
		record[k] = v
	}
	record["receivedAt"] = time.Now().UTC().Format(time.RFC3339Nano)
	// Each file is complete before publication. Single native host serializes its requests.
	dir := filepath.Dir(path)
	if e := os.MkdirAll(dir, 0700); e != nil {
		return nil, e
	}
	b, e := json.MarshalIndent(record, "", "  ")
	if e != nil {
		return nil, e
	}
	f, e := os.CreateTemp(dir, ".event-*")
	if e != nil {
		return nil, e
	}
	defer os.Remove(f.Name())
	if _, e = f.Write(b); e == nil {
		e = f.Sync()
	}
	ce := f.Close()
	if e != nil {
		return nil, e
	}
	if ce != nil {
		return nil, ce
	}
	if e = os.Link(f.Name(), path); e != nil {
		if errors.Is(e, os.ErrExist) {
			return persistEvent(root, event)
		}
		return nil, e
	}
	return map[string]any{"ok": true, "id": id, "delivery": "persisted"}, nil
}
func Dispatch(root string, message map[string]any) (map[string]any, error) {
	s, raw, e := loadSession(root)
	if e != nil {
		return nil, e
	}
	if stringField(message, "type") == "studio" {
		var connection map[string]string
		if err := readJSON(filepath.Join(root, ".craft", "studio-connection.json"), &connection); err != nil {
			return nil, errors.New("abre craft_studio action local desde el agente primero")
		}
		u, err := url.Parse(connection["url"])
		if err != nil || u.Scheme != "http" || u.Hostname() != "127.0.0.1" || u.Path != "/studio" || u.Fragment == "" {
			return nil, errors.New("conexión local inválida")
		}
		return map[string]any{"ok": true, "url": u.String()}, nil
	}
	if stringField(message, "type") == "capture" {
		return captureView(root, s, message)
	}
	if stringField(message, "type") == "session" {
		findings, e := Findings(root)
		if e != nil {
			return nil, e
		}
		approved := map[string]string{}
		events, _ := filepath.Glob(filepath.Join(root, ".craft", "events", "*.json"))
		for _, path := range events {
			b, err := os.ReadFile(path)
			if err != nil {
				continue
			}
			var event struct {
				Kind      string    `json:"kind"`
				ProjectID string    `json:"projectId"`
				Revision  string    `json:"revision"`
				Snapshots []Finding `json:"approvedFindings"`
			}
			if json.Unmarshal(b, &event) == nil && event.Kind == "findings.approved" && event.ProjectID == s.ProjectID && event.Revision == s.Revision {
				for _, snapshot := range event.Snapshots {
					approved[snapshot.ID] = snapshot.ContentHash
				}
			}
		}
		current := []Finding{}
		for _, f := range findings {
			if f.ProjectID == s.ProjectID && f.Revision == s.Revision {
				if approved[f.ID] == f.ContentHash {
					f.Status = "approved"
				}
				f.Preview = thumbnail(root, f)
				f.TextPreview = textPreview(root, f)
				current = append(current, f)
			}
		}
		raw["agentFindings"] = current
		if workflow, err := LoadWorkflow(root); err == nil {
			raw["workflow"] = workflow
		}
		return map[string]any{"ok": true, "session": raw}, nil
	}
	if stringField(message, "type") != "event" {
		return nil, errors.New("operación desconocida")
	}
	event, ok := message["event"].(map[string]any)
	if !ok {
		return nil, errors.New("evento inválido")
	}
	if stringField(event, "projectId") != s.ProjectID || stringField(event, "revision") != s.Revision {
		return nil, errors.New("revisión obsoleta; actualiza el panel")
	}
	direction := stringField(event, "directionId")
	found := false
	for _, d := range s.Directions {
		if d.ID == direction {
			found = true
		}
	}
	if !found {
		return nil, errors.New("propuesta desconocida")
	}
	kind := stringField(event, "kind")
	if kind == "findings.approved" {
		ids, ok := event["findingIds"].([]any)
		if !ok || len(ids) == 0 {
			return nil, errors.New("selecciona hallazgos")
		}
		findings, e := Findings(root)
		if e != nil {
			return nil, e
		}
		index := map[string]Finding{}
		for _, f := range findings {
			index[f.ID] = f
		}
		expected, ok := event["findingHashes"].(map[string]any)
		if !ok {
			return nil, errors.New("falta el hash del hallazgo mostrado")
		}
		snapshots := []Finding{}
		seen := map[string]bool{}
		for _, v := range ids {
			id, ok := v.(string)
			f, exists := index[id]
			if !ok || !exists || seen[id] || f.Revision != s.Revision || f.ProjectID != s.ProjectID || f.DirectionID != direction {
				return nil, errors.New("hallazgo ajeno a la revisión")
			}
			if expected[id] != f.ContentHash {
				return nil, errors.New("el hallazgo cambió; vuelve a revisarlo")
			}
			f.Status = "approved"
			f.Preview = ""
			f.TextPreview = ""
			snapshots = append(snapshots, f)
			seen[id] = true
			p, e := filepath.EvalSymlinks(filepath.Join(root, f.Evidence))
			base, _ := filepath.Abs(filepath.Join(root, ".codegraft", "evidence"))
			base, _ = filepath.EvalSymlinks(base)
			if e != nil {
				return nil, e
			}
			p, _ = filepath.Abs(p)
			if !within(base, p) {
				return nil, errors.New("evidencia fuera del proyecto")
			}
			b, e := os.ReadFile(p)
			if e != nil || hash(b) != f.EvidenceHash {
				return nil, errors.New("evidencia cambió; vuelve a revisar")
			}
		}
		event["approvedFindings"] = snapshots
		return persistEvent(root, event)
	}
	if kind != "direction.selected" && kind != "comments.saved" && kind != "feedback.submitted" && kind != "design.approved" && kind != "implementation.requested" {
		return nil, errors.New("evento desconocido")
	}
	comments := []any{}
	if value, exists := event["comments"]; exists && value != nil {
		var ok bool
		comments, ok = value.([]any)
		if !ok {
			return nil, errors.New("comentarios inválidos")
		}
	}
	if len(comments) > 20 {
		return nil, errors.New("máximo 20 comentarios")
	}
	for _, v := range comments {
		c, ok := v.(map[string]any)
		if !ok {
			return nil, errors.New("comentario inválido")
		}
		text := stringField(c, "text")
		if len(strings.TrimSpace(text)) == 0 || len(text) > 4000 || stringField(c, "projectId") != s.ProjectID || stringField(c, "revision") != s.Revision || stringField(c, "directionId") != direction || !validView(s, direction, stringField(c, "viewId")) {
			return nil, errors.New("comentario ajeno a la vista o inválido")
		}
	}
	if kind == "feedback.submitted" && len(comments) == 0 {
		return nil, errors.New("no hay comentarios")
	}
	if kind == "design.approved" || kind == "implementation.requested" {
		var studio struct {
			Drafts []struct {
				ProjectID   string `json:"projectId"`
				Revision    string `json:"revision"`
				DirectionID string `json:"directionId"`
			} `json:"drafts"`
		}
		if err := readJSON(filepath.Join(root, ".craft", "studio-review.json"), &studio); err != nil && !errors.Is(err, os.ErrNotExist) {
			return nil, err
		}
		for _, draft := range studio.Drafts {
			if draft.ProjectID == s.ProjectID && draft.Revision == s.Revision && draft.DirectionID == direction {
				return nil, errors.New("envía primero los borradores de Studio")
			}
		}
	}
	if (kind == "design.approved" || kind == "implementation.requested") && len(comments) > 0 {
		return nil, errors.New("envía primero los comentarios")
	}
	if !uuidPattern.MatchString(stringField(event, "id")) {
		return nil, errors.New("ID inválido")
	}
	eventPath := filepath.Join(root, ".craft", "events", stringField(event, "id")+".json")
	if _, statErr := os.Stat(eventPath); statErr == nil {
		return persistEvent(root, event)
	}
	workflowKind := kind
	if kind == "implementation.requested" {
		workflowKind = "design.approved"
	}
	if err := ValidateReviewEvent(root, workflowKind, direction, len(comments)); err != nil {
		return nil, err
	}
	result, err := persistEvent(root, event)
	if err != nil {
		return nil, err
	}
	if duplicate, _ := result["duplicate"].(bool); duplicate {
		return result, nil
	}
	if err = ApplyReviewEvent(root, workflowKind, direction, len(comments)); err != nil {
		return nil, err
	}
	return result, nil
}
func Serve(root string, r io.Reader, w io.Writer) error {
	for {
		var header [4]byte
		_, e := io.ReadFull(r, header[:])
		if e == io.EOF {
			return nil
		}
		if e != nil {
			return e
		}
		n := binary.NativeEndian.Uint32(header[:])
		if n > MaxMessage {
			return errors.New("mensaje demasiado grande")
		}
		b := make([]byte, int(n))
		if _, e = io.ReadFull(r, b); e != nil {
			return e
		}
		var m map[string]any
		var response map[string]any
		if e = json.Unmarshal(b, &m); e == nil {
			response, e = Dispatch(root, m)
		}
		if e != nil {
			response = map[string]any{"ok": false, "error": e.Error()}
		}
		b, e = json.Marshal(response)
		if e != nil {
			return e
		}
		if len(b) > MaxMessage {
			b = []byte(`{"ok":false,"error":"respuesta demasiado grande"}`)
		}
		binary.NativeEndian.PutUint32(header[:], uint32(len(b)))
		if _, e = w.Write(header[:]); e != nil {
			return e
		}
		if _, e = w.Write(b); e != nil {
			return e
		}
	}
}
func NativeProject() (string, error) {
	exe, e := os.Executable()
	if e != nil {
		return "", e
	}
	b, e := os.ReadFile(filepath.Join(filepath.Dir(exe), "config.json"))
	if e != nil {
		return "", e
	}
	var config struct {
		Project string `json:"project"`
	}
	if e = json.Unmarshal(b, &config); e != nil {
		return "", e
	}
	if !filepath.IsAbs(config.Project) {
		return "", fmt.Errorf("proyecto absoluto requerido")
	}
	return config.Project, nil
}
