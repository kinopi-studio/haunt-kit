# Requirements Document

## Introduction

A small login page, written the way Kiro writes requirements.

## Requirements

### Requirement 1

**User Story:** As a user, I want to log in, so that I can see my data.

#### Acceptance Criteria

1. WHEN a user enters a valid password THEN the system SHALL show the dashboard
2. WHEN a user enters a valid password and has no profile THEN the system SHALL hide the dashboard
3. IF the password is wrong THEN the system SHALL show an error message
4. WHILE the account is locked the system SHALL reject every login
5. THE system SHALL encrypt every password

### Requirement 2

**User Story:** As an admin, I want to lock accounts, so that stolen accounts are safe.

#### Acceptance Criteria

1. WHEN an admin locks an account THEN the system SHALL reject every login
2. WHEN an admin locks an account THEN the system SHALL accept every login
