# Requirements Document: Thermostat

### Requirement 1: Heating

**User Story:** As a tenant, I want the heating to follow the temperature, so that the flat is warm.

#### Acceptance Criteria

- **T1.1** WHEN the room is colder than the target, THE thermostat SHALL switch the heating on.
- **T1.2** WHEN the room is warmer than the target, THE thermostat SHALL switch the heating off.
- **T1.3** IF the sensor fails, THEN THE thermostat SHALL show an error.
- **T1.4** WHILE a window is open, THE thermostat SHALL pause the heating.
- **T1.5** WHERE a schedule is set, THE thermostat SHALL follow it.
- **T1.6** THE thermostat SHALL keep the target between 5 and 30 degrees.
