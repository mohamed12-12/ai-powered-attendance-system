'use client';

import { useEffect, useState } from 'react';
import { fetchJson } from '@/lib/client-api';
import { Button, Card, Input, SectionTitle, Select } from '@/components/ui';

type Employee = {
  id: string;
  fingerprintId: string | null;
  name: string;
  departmentId: string | null;
  jobTitle: string | null;
  hireDate: string | null;
  isActive: boolean;
};

export function EmployeesClient() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [submittingError, setSubmittingError] = useState('');
  const [form, setForm] = useState({
    name: '',
    fingerprintId: '',
    departmentId: '',
    jobTitle: '',
    hireDate: '',
    isActive: true,
  });

  const loadEmployees = async () => {
    setLoading(true);
    try {
      const response = await fetchJson<{ data: Employee[] }>('/api/employees');
      setEmployees(response.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load employees.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadEmployees();
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setForm({
      name: '',
      fingerprintId: '',
      departmentId: '',
      jobTitle: '',
      hireDate: '',
      isActive: true,
    });
  };

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setSubmittingError('');

    try {
      const payload = {
        name: form.name,
        fingerprintId: form.fingerprintId || null,
        departmentId: form.departmentId || null,
        jobTitle: form.jobTitle || null,
        hireDate: form.hireDate || null,
        isActive: form.isActive,
      };

      const response = editingId
        ? await fetchJson<{ data: Employee }>(`/api/employees/${editingId}`, {
            method: 'PATCH',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(payload),
          })
        : await fetchJson<{ data: Employee }>('/api/employees', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(payload),
          });

      if (response.data) {
        await loadEmployees();
        resetForm();
      }
    } catch (err) {
      setSubmittingError(err instanceof Error ? err.message : 'Unable to save employee.');
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (employee: Employee) => {
    setEditingId(employee.id);
    setForm({
      name: employee.name,
      fingerprintId: employee.fingerprintId ?? '',
      departmentId: employee.departmentId ?? '',
      jobTitle: employee.jobTitle ?? '',
      hireDate: employee.hireDate ?? '',
      isActive: employee.isActive,
    });
  };

  return (
    <div className="page-stack">
      <SectionTitle title="Employees" description="Create and maintain fingerprint mappings." />
      {error || submittingError ? <Card><p className="error-text">{error || submittingError}</p></Card> : null}

      <div className="grid-two">
        <Card>
          <form className="form-stack" onSubmit={submit}>
            <h3>{editingId ? 'Edit employee' : 'New employee'}</h3>
            <Input placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <Input
              placeholder="Fingerprint ID"
              value={form.fingerprintId}
              onChange={(e) => setForm({ ...form, fingerprintId: e.target.value })}
            />
            <Input
              placeholder="Department ID"
              value={form.departmentId}
              onChange={(e) => setForm({ ...form, departmentId: e.target.value })}
            />
            <Input
              placeholder="Job title"
              value={form.jobTitle}
              onChange={(e) => setForm({ ...form, jobTitle: e.target.value })}
            />
            <Input
              type="date"
              value={form.hireDate}
              onChange={(e) => setForm({ ...form, hireDate: e.target.value })}
            />
            <Select value={String(form.isActive)} onChange={(e) => setForm({ ...form, isActive: e.target.value === 'true' })}>
              <option value="true">Active</option>
              <option value="false">Inactive</option>
            </Select>
            <div className="button-row">
              <Button type="submit" disabled={saving || !form.name.trim()}>{saving ? 'Saving...' : 'Save employee'}</Button>
              {editingId ? <Button variant="secondary" type="button" onClick={resetForm}>Cancel</Button> : null}
            </div>
          </form>
        </Card>

        <Card>
          <h3>Employee list</h3>
          {loading ? <p>Loading employees...</p> : null}
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Fingerprint</th>
                  <th>Department</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {employees.map((employee) => (
                  <tr key={employee.id}>
                    <td>{employee.name}</td>
                    <td>{employee.fingerprintId ?? '-'}</td>
                    <td>{employee.departmentId ?? '-'}</td>
                    <td>{employee.isActive ? 'Active' : 'Inactive'}</td>
                    <td>
                      <Button variant="ghost" onClick={() => startEdit(employee)}>Edit</Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!loading && employees.length === 0 ? <p>No employees yet. Add the first employee using the form.</p> : null}
        </Card>
      </div>
    </div>
  );
}
