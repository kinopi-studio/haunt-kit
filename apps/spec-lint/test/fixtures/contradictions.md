# Requirements Document: Editor

### Requirement 1: Autosave

#### Acceptance Criteria

- **E1.1** WHEN the disk is full, THE editor SHALL enable autosave.
- **E1.2** WHEN the user presses Save, THE editor SHALL save the file.

### Requirement 2: Warnings

#### Acceptance Criteria

- **E2.1** WHEN the disk is full and the file is large, THE editor SHALL disable autosave.
- **E2.2** WHEN the disk is full, THE editor SHALL show a warning.
- **E2.3** WHEN the disk is full, THE editor SHALL NOT show a warning.
- **E2.4** WHEN the user presses Save, THE editor SHALL hide the toolbar.
- **E2.5** WHEN the user presses Save, THE server SHALL NOT save the file.
- **E2.6** THE editor SHALL show the toolbar.

### Requirement 3: Prohibitions only

#### Acceptance Criteria

- **E3.1** THE editor SHALL NOT show the menu.
- **E3.2** THE editor SHALL NOT hide the menu.
