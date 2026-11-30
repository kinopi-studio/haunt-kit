/** The requirements file the page opens with. It has a few faults on purpose, one of each kind the linter finds. */
export const SAMPLE = `# Requirements Document: Smart door

## Introduction

A door that opens for the people it knows. This sample has faults on purpose.

## Requirements

### Requirement 1: Letting people in

**User Story:** As a resident, I want the door to open when I arrive, so that I do not need a key.

#### Acceptance Criteria

- **D1.1** WHEN a resident is near the door, THE door SHALL open.
- **D1.2** WHEN a resident is near the door and the alarm is armed, THE door SHALL NOT open.
- **D1.3** WHEN the alarm is armed, THE door SHALL lock.
- **D1.4** THE door SHALL log every opening.
- **D1.5** WHEN a resident is near the door, THE door SHALL log every opening.
- THE door SHALL be quiet.

### Requirement 2: Lights

#### Acceptance Criteria

- **D2.1** WHEN it is dark, THE hall light SHALL be on.
- **D2.2** WHEN it is dark and a resident is near the door, THE hall light SHALL be off.
- **D2.3** WHEN a resident is home, THE hall light SHALL show the welcome sign.
- **D2.4** WHEN a resident is home, THE hall light shall hide the welcome sign.
- **D2.5** WHEN , THE hall light SHALL blink.

### Requirement 3: The alarm

#### Acceptance Criteria

- **D3.1** WHEN the door is forced, THE alarm SHALL sound.
- **D3.2** EVERY night at ten the alarm SHALL arm itself.
- **D3.3** WHEN a resident is near the door, THE door SHALL close.
`;
