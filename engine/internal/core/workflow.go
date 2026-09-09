package core

import (
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"time"
)

type Stage string

const (
	StageDiscovered        Stage = "discovered"
	StageDirectionsReady   Stage = "directions_ready"
	StageDirectionSelected Stage = "direction_selected"
	StageReviewing         Stage = "reviewing"
	StageChangesRequested  Stage = "changes_requested"
	StageDesignApproved    Stage = "design_approved"
	StageSpecReady         Stage = "implementation_spec_ready"
	StageImplementing      Stage = "implementing"
	StageValidating        Stage = "validating"
	StageCompleted         Stage = "completed"
)

type Workflow struct {
	Schema            string   `json:"schema"`
	ProjectID         string   `json:"projectId"`
	Mode              string   `json:"mode"`
	Platform          string   `json:"platform"`
	Stage             Stage    `json:"stage"`
	Revision          int      `json:"revision"`
	SelectedDirection string   `json:"selectedDirection,omitempty"`
	ApprovedRevision  int      `json:"approvedRevision,omitempty"`
	PendingComments   int      `json:"pendingComments"`
	History           []Record `json:"history"`
	UpdatedAt         string   `json:"updatedAt"`
}

type Record struct {
	Stage    Stage  `json:"stage"`
	Revision int    `json:"revision"`
	Event    string `json:"event"`
	At       string `json:"at"`
}

func workflowPath(root string) string { return filepath.Join(root, ".codegraft", "workflow.json") }

func LoadWorkflow(root string) (Workflow, error) {
	var w Workflow
	b, err := os.ReadFile(workflowPath(root))
	if err != nil {
		return w, err
	}
	err = json.Unmarshal(b, &w)
	return w, err
}

func NewWorkflow(root, projectID, mode, platform string) (Workflow, error) {
	if projectID == "" || (mode != "new" && mode != "existing") || !validPlatform(platform) {
		return Workflow{}, errors.New("projectId, mode new|existing and a supported platform are required")
	}
	w := Workflow{Schema: "codegraft.workflow.v1", ProjectID: projectID, Mode: mode, Platform: platform, Stage: StageDiscovered, Revision: 1}
	w.record("workflow.created")
	return w, saveWorkflow(root, w)
}

func validPlatform(v string) bool {
	switch v {
	case "web", "desktop", "mobile", "tui":
		return true
	}
	return false
}

func (w *Workflow) record(event string) {
	w.UpdatedAt = time.Now().UTC().Format(time.RFC3339Nano)
	w.History = append(w.History, Record{Stage: w.Stage, Revision: w.Revision, Event: event, At: w.UpdatedAt})
}

func saveWorkflow(root string, w Workflow) error { return AtomicJSON(workflowPath(root), w) }

func advance(root string, allowed []Stage, next Stage, event string, mutate func(*Workflow)) (Workflow, error) {
	w, err := LoadWorkflow(root)
	if err != nil {
		return w, err
	}
	ok := false
	for _, stage := range allowed {
		if w.Stage == stage {
			ok = true
		}
	}
	if !ok {
		return w, errors.New("workflow stage does not allow this action")
	}
	if mutate != nil {
		mutate(&w)
	}
	w.Stage = next
	w.record(event)
	return w, saveWorkflow(root, w)
}

func SelectDirection(root, direction string) (Workflow, error) {
	if direction == "" {
		return Workflow{}, errors.New("direction is required")
	}
	session, _, err := loadSession(root)
	if err != nil {
		return Workflow{}, err
	}
	found := false
	for _, candidate := range session.Directions {
		if candidate.ID == direction {
			found = true
			break
		}
	}
	if !found {
		return Workflow{}, errors.New("direction is not part of the current review session")
	}
	return advance(root, []Stage{StageDirectionsReady, StageDirectionSelected}, StageDirectionSelected, "direction.selected", func(w *Workflow) {
		w.SelectedDirection = direction
	})
}

func ApplyReviewEvent(root, kind, direction string, comments int) error {
	w, err := LoadWorkflow(root)
	if err != nil {
		return nil // legacy sessions remain supported
	}
	if direction != "" && w.SelectedDirection != "" && direction != w.SelectedDirection {
		return errors.New("event direction differs from selected direction")
	}
	switch kind {
	case "direction.selected":
		_, err = SelectDirection(root, direction)
	case "feedback.submitted":
		if w.Stage == StageDirectionsReady {
			_, err = advance(root, []Stage{StageDirectionsReady}, StageDirectionsReady, kind, func(w *Workflow) { w.PendingComments = comments })
			return err
		}
		_, err = advance(root, []Stage{StageReviewing, StageChangesRequested}, StageChangesRequested, kind, func(w *Workflow) { w.PendingComments = comments })
	case "design.approved":
		if comments != 0 {
			return errors.New("design cannot be approved with pending comments")
		}
		_, err = advance(root, []Stage{StageReviewing}, StageDesignApproved, kind, func(w *Workflow) {
			w.ApprovedRevision = w.Revision
			w.PendingComments = 0
		})
	case "implementation.started":
		_, err = advance(root, []Stage{StageSpecReady}, StageImplementing, kind, nil)
	case "validation.started":
		_, err = advance(root, []Stage{StageImplementing}, StageValidating, kind, nil)
	case "validation.passed":
		_, err = advance(root, []Stage{StageValidating}, StageCompleted, kind, nil)
	}
	return err
}

func ValidateReviewEvent(root, kind, direction string, comments int) error {
	w, err := LoadWorkflow(root)
	if err != nil {
		return nil
	}
	if direction != "" && w.SelectedDirection != "" && direction != w.SelectedDirection {
		return errors.New("event direction differs from selected direction")
	}
	switch kind {
	case "direction.selected":
		if w.Stage != StageDirectionsReady && w.Stage != StageDirectionSelected {
			return errors.New("workflow stage does not allow direction selection")
		}
	case "feedback.submitted":
		if w.Stage != StageReviewing && w.Stage != StageChangesRequested && w.Stage != StageDirectionsReady {
			return errors.New("workflow stage does not allow feedback")
		}
	case "design.approved":
		if comments != 0 || w.Stage != StageReviewing {
			return errors.New("only a review without pending comments can be approved")
		}
	}
	return nil
}
