'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { fetchJson } from '@/lib/client-api';
import { Card, SectionTitle, StatusBadge } from '@/components/ui';
import { cairoDateKey, formatDay } from '@/lib/date-client';

type Employee = { id: string };
type UploadBatch = { id: string; fileName: string; status: string; createdAt?: string };
type ReportRow = { status: string; employeeId: string; attendanceDate: string };

export function DashboardClient() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [batches, setBatches] = useState<UploadBatch[]>([]);
  const [dailyRows, setDailyRows] = useState<ReportRow[]>([]);
  const [exceptionRows, setExceptionRows] = useState<ReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const [employeesRes, uploadsRes, dailyRes, exceptionsRes] = await Promise.all([
          fetchJson<{ data: Employee[] }>('/api/employees'),
          fetchJson<{ data: UploadBatch[] }>('/api/uploads'),
          fetchJson<{ data: ReportRow[] }>(`/api/reports/daily?dateFrom=${cairoDateKey(new Date())}&dateTo=${cairoDateKey(new Date())}`),
          fetchJson<{ data: ReportRow[] }>(`/api/reports/exceptions?dateFrom=${cairoDateKey(new Date())}&dateTo=${cairoDateKey(new Date())}`),
        ]);
        setEmployees(employeesRes.data);
        setBatches(uploadsRes.data);
        setDailyRows(dailyRes.data);
        setExceptionRows(exceptionsRes.data);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
      } finally {
        setLoading(false);
      }
    };

    void load();
  }, []);

  const metrics = useMemo(
    () => [
      { label: 'Employees', value: employees.length },
      { label: 'Batches', value: batches.length },
      { label: 'Ready to process', value: batches.filter((batch) => batch.status === 'READY_TO_PROCESS').length },
      { label: 'Needs mapping', value: batches.filter((batch) => batch.status === 'NEEDS_MAPPING').length },
      { label: 'Today rows', value: dailyRows.length },
      { label: 'Exceptions today', value: exceptionRows.length },
    ],
    [employees.length, batches.length, dailyRows.length, exceptionRows.length],
  );

  return (
    <div className="page-stack">
      <SectionTitle
        title="Dashboard"
        description="Operational snapshot for HR and attendance review."
        action={<Link className="ui-button primary" href="/uploads">Upload attendance</Link>}
      />

      {error ? <Card><p className="error-text">{error}</p></Card> : null}
      {loading ? <Card><p>Loading summary...</p></Card> : null}

      <div className="metric-grid">
        {metrics.map((metric) => (
          <Card key={metric.label}>
            <p className="metric-label">{metric.label}</p>
            <strong className="metric-value">{metric.value}</strong>
          </Card>
        ))}
      </div>

      <div className="grid-two">
        <Card>
          <SectionTitle title="Recent uploads" description="Latest batches and processing state." />
          <div className="list-stack">
            {batches.slice(0, 5).map((batch) => (
              <Link key={batch.id} href={`/uploads/${batch.id}`} className="row-link">
                <span>{batch.fileName}</span>
                <StatusBadge value={batch.status} />
              </Link>
            ))}
            {!loading && batches.length === 0 ? <p>No uploads yet. Start by uploading a file.</p> : null}
          </div>
        </Card>

        <Card>
          <SectionTitle title="Today" description={`Daily rows for ${formatDay(new Date())}.`} />
          <div className="list-stack">
            {dailyRows.slice(0, 5).map((row) => (
              <div key={`${row.employeeId}-${row.attendanceDate}`} className="data-row">
                <span>{row.employeeId}</span>
                <StatusBadge value={row.status} />
              </div>
            ))}
            {!loading && dailyRows.length === 0 ? <p>No attendance rows were calculated for today.</p> : null}
          </div>
        </Card>
      </div>
    </div>
  );
}
