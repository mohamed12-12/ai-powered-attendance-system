'use client';

import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { fetchJson } from '@/lib/client-api';
import { Button, Card, Input, SectionTitle, Select, Textarea } from '@/components/ui';

type UnknownFingerprint = {
  fingerprintId: string;
  batchPunchCount: number;
  firstSeenAt: string;
  lastSeenAt: string;
  status: string;
};

type Employee = { id: string; name: string };

type RowState = {
  employeeId: string;
  name: string;
  departmentId: string;
  jobTitle: string;
  hireDate: string;
  isActive: boolean;
  actorUserId: string;
};

const initialRowState = (): RowState => ({
  employeeId: '',
  name: '',
  departmentId: '',
  jobTitle: '',
  hireDate: '',
  isActive: true,
  actorUserId: '',
});

export function UnknownFingerprintsClient() {
  const searchParams = useSearchParams();
  const [batchId, setBatchId] = useState('');
  const [unknowns, setUnknowns] = useState<UnknownFingerprint[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [rowState, setRowState] = useState<Record<string, RowState>>({});
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  const loadEmployees = async () => {
    const response = await fetchJson<{ data: Employee[] }>('/api/employees');
    setEmployees(response.data);
  };

  const loadUnknowns = async (nextBatchId: string) => {
    if (!nextBatchId.trim()) {
      setUnknowns([]);
      return;
    }

    setLoading(true);
    try {
      const response = await fetchJson<{ data: UnknownFingerprint[] }>(
        `/api/unknown-fingerprints?batchId=${encodeURIComponent(nextBatchId.trim())}`,
      );
      setUnknowns(response.data);
      setRowState((current) => {
        const next = { ...current };
        response.data.forEach((unknown) => {
          if (!next[unknown.fingerprintId]) {
            next[unknown.fingerprintId] = initialRowState();
          }
        });
        return next;
      });
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Unable to load unknown fingerprints.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadEmployees();
  }, []);

  useEffect(() => {
    const initialBatchId = searchParams.get('batchId') ?? '';
    if (initialBatchId) {
      setBatchId(initialBatchId);
      void loadUnknowns(initialBatchId);
    }
  }, [searchParams]);

  const visibleUnknowns = useMemo(() => unknowns, [unknowns]);

  const runSearch = async () => {
    setMessage('');
    await loadUnknowns(batchId);
  };

  const mapExisting = async (fingerprintId: string) => {
    const state = rowState[fingerprintId];
    setMessage('');
    try {
      await fetchJson(`/api/unknown-fingerprints/${fingerprintId}/map-existing`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          batchId,
          employeeId: state.employeeId,
          actorUserId: state.actorUserId || null,
        }),
      });
      await loadUnknowns(batchId);
      setMessage(`Mapped ${fingerprintId}.`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Unable to map fingerprint.');
    }
  };

  const createAndMap = async (fingerprintId: string) => {
    const state = rowState[fingerprintId];
    setMessage('');
    try {
      await fetchJson(`/api/unknown-fingerprints/${fingerprintId}/create-and-map`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          batchId,
          name: state.name,
          departmentId: state.departmentId || null,
          jobTitle: state.jobTitle || null,
          hireDate: state.hireDate || null,
          isActive: state.isActive,
          actorUserId: state.actorUserId || null,
        }),
      });
      await loadUnknowns(batchId);
      setMessage(`Created employee and mapped ${fingerprintId}.`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Unable to create employee.');
    }
  };

  const ignore = async (fingerprintId: string) => {
    const state = rowState[fingerprintId];
    setMessage('');
    try {
      await fetchJson(`/api/unknown-fingerprints/${fingerprintId}/ignore`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          batchId,
          actorUserId: state.actorUserId || null,
        }),
      });
      await loadUnknowns(batchId);
      setMessage(`Ignored ${fingerprintId}.`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Unable to ignore fingerprint.');
    }
  };

  return (
    <div className="page-stack">
      <SectionTitle
        title="Unknown fingerprints"
        description="Resolve unresolved fingerprints by batch."
      />

      <Card>
        <div className="form-inline">
          <Input placeholder="Batch ID" value={batchId} onChange={(e) => setBatchId(e.target.value)} />
          <Button onClick={runSearch} disabled={!batchId.trim()}>Load batch</Button>
        </div>
        <p className="help-text">
          Enter a batch ID to review unresolved fingerprints. You can also open this page from a batch details page.
        </p>
        {message ? <p className="help-text">{message}</p> : null}
      </Card>

      <Card>
        <h3>Unresolved IDs</h3>
        {loading ? <p>Loading unknown fingerprints...</p> : null}
        <div className="stack">
          {visibleUnknowns.map((unknown) => (
            <div key={unknown.fingerprintId} className="unknown-row">
              <div className="unknown-head">
                <strong>{unknown.fingerprintId}</strong>
                <span>{unknown.batchPunchCount} punches</span>
              </div>

              <div className="grid-two tight">
                <div className="form-stack">
                  <h4>Map to existing employee</h4>
                  <Select
                    value={rowState[unknown.fingerprintId]?.employeeId ?? ''}
                    onChange={(e) =>
                      setRowState((current) => ({
                        ...current,
                        [unknown.fingerprintId]: {
                          ...(current[unknown.fingerprintId] ?? initialRowState()),
                          employeeId: e.target.value,
                        },
                      }))
                    }
                  >
                    <option value="">Choose employee</option>
                    {employees.map((employee) => (
                      <option key={employee.id} value={employee.id}>
                        {employee.name} ({employee.id})
                      </option>
                    ))}
                  </Select>
                  <Input
                    placeholder="Actor user ID"
                    value={rowState[unknown.fingerprintId]?.actorUserId ?? ''}
                    onChange={(e) =>
                      setRowState((current) => ({
                        ...current,
                        [unknown.fingerprintId]: {
                          ...(current[unknown.fingerprintId] ?? initialRowState()),
                          actorUserId: e.target.value,
                        },
                      }))
                    }
                  />
                  <Button onClick={() => void mapExisting(unknown.fingerprintId)}>Map existing</Button>
                </div>

                <div className="form-stack">
                  <h4>Create employee and map</h4>
                  <Input
                    placeholder="Employee name"
                    value={rowState[unknown.fingerprintId]?.name ?? ''}
                    onChange={(e) =>
                      setRowState((current) => ({
                        ...current,
                        [unknown.fingerprintId]: {
                          ...(current[unknown.fingerprintId] ?? initialRowState()),
                          name: e.target.value,
                        },
                      }))
                    }
                  />
                  <Input
                    placeholder="Department ID"
                    value={rowState[unknown.fingerprintId]?.departmentId ?? ''}
                    onChange={(e) =>
                      setRowState((current) => ({
                        ...current,
                        [unknown.fingerprintId]: {
                          ...(current[unknown.fingerprintId] ?? initialRowState()),
                          departmentId: e.target.value,
                        },
                      }))
                    }
                  />
                  <Input
                    placeholder="Job title"
                    value={rowState[unknown.fingerprintId]?.jobTitle ?? ''}
                    onChange={(e) =>
                      setRowState((current) => ({
                        ...current,
                        [unknown.fingerprintId]: {
                          ...(current[unknown.fingerprintId] ?? initialRowState()),
                          jobTitle: e.target.value,
                        },
                      }))
                    }
                  />
                  <Input
                    type="date"
                    value={rowState[unknown.fingerprintId]?.hireDate ?? ''}
                    onChange={(e) =>
                      setRowState((current) => ({
                        ...current,
                        [unknown.fingerprintId]: {
                          ...(current[unknown.fingerprintId] ?? initialRowState()),
                          hireDate: e.target.value,
                        },
                      }))
                    }
                  />
                  <Select
                    value={String(rowState[unknown.fingerprintId]?.isActive ?? true)}
                    onChange={(e) =>
                      setRowState((current) => ({
                        ...current,
                        [unknown.fingerprintId]: {
                          ...(current[unknown.fingerprintId] ?? initialRowState()),
                          isActive: e.target.value === 'true',
                        },
                      }))
                    }
                  >
                    <option value="true">Active</option>
                    <option value="false">Inactive</option>
                  </Select>
                  <Button onClick={() => void createAndMap(unknown.fingerprintId)}>Create & map</Button>
                </div>
              </div>

              <div className="button-row">
                <Button variant="secondary" onClick={() => void ignore(unknown.fingerprintId)}>Ignore</Button>
              </div>
            </div>
          ))}
          {!loading && batchId.trim() && visibleUnknowns.length === 0 ? (
            <p>No unresolved fingerprints for this batch. You can process it now.</p>
          ) : null}
          {!loading && !batchId.trim() ? <p>Choose a batch ID to begin.</p> : null}
        </div>
      </Card>
    </div>
  );
}
