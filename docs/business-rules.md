# Attendance Business Rules

## Work Schedule

Country: Egypt

Working Days:
Sunday to Thursday

Weekend:
Friday and Saturday

Weekly Hours:
40

Required Daily Hours:
8

---

## Punch Rules

Punch Type:

0 = Check In

1 = Check Out

---

## Attendance Calculation

For each employee per day:

Check-In:
First IN punch

Check-Out:
Last OUT punch

Worked Hours:
Check-Out - Check-In

---

## Attendance Status

If no check-in:
Missing Check-In

If no check-out:
Missing Check-Out

If worked hours < required hours:
Shortage

If worked hours = required hours:
Complete

If worked hours > required hours:
Overtime

---

## Unknown Employee Rule

If fingerprint ID does not exist:

Mark as Unknown Employee

Require HR mapping before processing

---

## Audit Rule

Never delete raw punches.

Raw fingerprint records are immutable.
