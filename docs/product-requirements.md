# Fingerprint Attendance Management System

## Project Overview

Build a web-based attendance management system that processes fingerprint device logs and calculates employee attendance.

The system must not rely on AI for attendance calculations.

Attendance calculations must be deterministic and rule-based.

AI may only be used for explanations, reporting, analytics, and anomaly detection.

---

## Primary Goal

Allow HR users to:

* Upload fingerprint attendance files
* Map fingerprint IDs to employees
* Detect unknown employees
* Calculate attendance automatically
* Track overtime and shortages
* View dashboards and reports

---

## MVP Features

### Employee Management

* Create employee
* Edit employee
* Activate/deactivate employee
* Map fingerprint ID to employee

### Attendance Upload

* Upload CSV
* Upload TXT
* Upload Excel

### Attendance Processing

* Parse attendance records
* Validate records
* Store raw punches
* Calculate daily attendance

### Dashboard

* Total employees
* Present employees
* Missing checkouts
* Overtime hours
* Shortage hours
* Attendance percentage

### Reports

* Daily report
* Monthly report
* Export Excel

---

## Future Features

* Leave management
* Payroll integration
* Shift management
* AI HR assistant
* Multi-country holiday support
