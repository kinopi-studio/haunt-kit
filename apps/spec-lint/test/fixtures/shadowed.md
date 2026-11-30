# Requirements Document: Door controller

## Requirements

### Requirement 1: Opening

**User Story:** As a visitor, I want the door to open when I arrive, so that I can come in.

#### Acceptance Criteria

1. WHEN a visitor is near the door, THE door controller SHALL open the door.
2. WHEN a visitor is near the door and the alarm is armed, THE door controller SHALL NOT open the door.
3. WHEN the alarm is armed, THE door controller SHALL close the door.
4. THE door controller SHALL log every opening.
5. WHEN a visitor is near the door, THE door controller SHALL log every opening.

### Requirement 2: Lamp

#### Acceptance Criteria

1. THE lamp SHALL be on.
2. WHILE the door is open, THE lamp SHALL be off.
3. WHEN the door is open and a visitor presses stop, THE lamp SHALL be off.
4. WHERE a dimmer is fitted, THE lamp SHALL be dimmed.
