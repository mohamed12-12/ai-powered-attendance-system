# Database Design

## employees

id UUID PK

fingerprint_id VARCHAR UNIQUE

name VARCHAR

department VARCHAR

job_title VARCHAR

hire_date DATE

is_active BOOLEAN

created_at TIMESTAMP

updated_at TIMESTAMP

---

## upload_batches

id UUID PK

file_name VARCHAR

uploaded_by VARCHAR

status VARCHAR

total_rows INTEGER

error_rows INTEGER

created_at TIMESTAMP

---

## raw_punches

id UUID PK

batch_id UUID

fingerprint_id VARCHAR

timestamp TIMESTAMP

punch_type INTEGER

device_id VARCHAR

raw_data JSONB

created_at TIMESTAMP

---

## daily_attendance

id UUID PK

employee_id UUID

attendance_date DATE

check_in TIMESTAMP

check_out TIMESTAMP

worked_minutes INTEGER

required_minutes INTEGER

shortage_minutes INTEGER

overtime_minutes INTEGER

status VARCHAR

created_at TIMESTAMP

updated_at TIMESTAMP

---

## holidays

id UUID PK

country_code VARCHAR

holiday_name VARCHAR

holiday_date DATE
