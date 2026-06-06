'use client';

import { useEffect, useMemo, useState } from 'react';
import { fetchBinary, fetchJson } from '@/lib/client-api';
import { Button, Card, Input, SectionTitle, Select, StatusBadge } from '@/components/ui';

const reports = [
  { key: 'daily', label: 'Daily' },
  { key: 'monthly', label: 'Monthly' },
  { key: 'employee', label: 'Employee' },
  { key: 'exceptions', label: 'Exceptions' },
  { key: 'overtime', label: 'Overtime' },
  { key: 'shortage', label: 'Shortage' },
] as const;

type ReportKey = (typeof reports)[number]['key'];

type ReportRow = Record<string, unknown>;

type AiExplanationResponse = {
  data: {
    kind: 'report-summary' | 'exception-explanation' | 'anomaly-explanation';
    report: ReportKey | 'daily' | 'exceptions';
    disclaimer: string;
    explanation: string;
    rowCount: number;
    summaryMetrics: Record<string, unknown>;
  };
};

export function ReportsClient() {
  const [report, setReport] = useState<ReportKey>('daily');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [status, setStatus] = useState('');
  const [rows, setRows] = useState<ReportRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiMessage, setAiMessage] = useState('');
  const [aiExplanation, setAiExplanation] = useState<AiExplanationResponse['data'] | null>(null);

  const query = useMemo(() => {
    const params = new URLSearchParams();
    if (dateFrom) params.set('dateFrom', dateFrom);
    if (dateTo) params.set('dateTo', dateTo);
    if (employeeId) params.set('employeeId', employeeId);
    if (departmentId) params.set('departmentId', departmentId);
    if (status) params.set('status', status);
    return params;
  }, [dateFrom, dateTo, employeeId, departmentId, status]);

  const loadReport = async (nextReport: ReportKey = report) => {
    setLoading(true);
    setMessage('');
    try {
      const response = await fetchJson<{ data: ReportRow[] }>(`/api/reports/${nextReport}?${query.toString()}`);
      setRows(response.data);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Unable to load report.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadReport(report);
  }, [report]);

  useEffect(() => {
    setAiExplanation(null);
    setAiMessage('');
  }, [report, dateFrom, dateTo, employeeId, departmentId, status]);

  const exportExcel = async () => {
    setMessage('');
    try {
      const response = await fetchBinary(`/api/reports/export/excel?report=${report}&${query.toString()}`);
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `${report}-attendance.xlsx`;
      anchor.click();
      URL.revokeObjectURL(url);
      setMessage('Excel export downloaded.');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Export failed.');
    }
  };

  const requestAiExplanation = async (mode: 'summary' | 'exceptions' | 'anomalies') => {
    setAiLoading(true);
    setAiMessage('');

    try {
      const payload = {
        filters: {
          dateFrom: dateFrom || null,
          dateTo: dateTo || null,
          employeeId: employeeId || null,
          departmentId: departmentId || null,
          status: status || null,
        },
      };

      const endpoint =
        mode === 'summary'
          ? '/api/ai/report-summary'
          : mode === 'exceptions'
            ? '/api/ai/exception-explanation'
            : '/api/ai/anomaly-explanation';

      const body =
        mode === 'summary'
          ? {
              report,
              filters: payload.filters,
            }
          : payload;

      const response = await fetchJson<AiExplanationResponse>(endpoint, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
        },
        body: JSON.stringify(body),
      });

      setAiExplanation(response.data);
    } catch (err) {
      setAiMessage(err instanceof Error ? err.message : 'Unable to generate AI explanation.');
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="page-stack">
      <SectionTitle
        title="Reports"
        description="Read-only attendance views backed by daily attendance records."
        action={<Button onClick={exportExcel}>Export Excel</Button>}
      />

      <Card>
        <div className="pill-row">
          {reports.map((item) => (
            <button
              key={item.key}
              className={`pill ${report === item.key ? 'active' : ''}`}
              type="button"
              onClick={() => setReport(item.key)}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="form-inline wrap">
          <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
          <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
          <Input placeholder="Employee ID" value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} />
          <Input placeholder="Department ID" value={departmentId} onChange={(e) => setDepartmentId(e.target.value)} />
          <Select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Any status</option>
            <option value="COMPLETE">Complete</option>
            <option value="OVERTIME">Overtime</option>
            <option value="SHORTAGE">Shortage</option>
            <option value="MISSING_CHECK_IN">Missing check-in</option>
            <option value="MISSING_CHECK_OUT">Missing checkout</option>
            <option value="WEEKEND">Weekend</option>
            <option value="HOLIDAY">Holiday</option>
          </Select>
          <Button onClick={() => void loadReport(report)}>Refresh</Button>
        </div>
        {message ? <p className="help-text">{message}</p> : null}
      </Card>

      <Card>
        <SectionTitle
          title="AI Explanation"
          description="Read-only explanations built from the calculated report rows on this page."
        />
        <div className="pill-row">
          <Button disabled={aiLoading} onClick={() => void requestAiExplanation('summary')}>
            Explain this report
          </Button>
          <Button variant="secondary" disabled={aiLoading} onClick={() => void requestAiExplanation('exceptions')}>
            Explain exceptions
          </Button>
          <Button variant="secondary" disabled={aiLoading} onClick={() => void requestAiExplanation('anomalies')}>
            Explain anomalies
          </Button>
        </div>
        {aiLoading ? <p>Generating explanation...</p> : null}
        {aiMessage ? <p className="help-text">{aiMessage}</p> : null}
        {aiExplanation ? (
          <div className="stack-gap-sm">
            <pre className="report-ai-output">{aiExplanation.explanation}</pre>
          </div>
        ) : (
          !aiLoading && <p>Generate a summary after choosing the report and filters you want HR to review.</p>
        )}
      </Card>

      <Card>
        <h3>{reports.find((item) => item.key === report)?.label} report</h3>
        {loading ? <p>Loading report...</p> : null}
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Employee</th>
                <th>Date / Month</th>
                <th>Status</th>
                <th>Worked</th>
                <th>Shortage</th>
                <th>Overtime</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => {
                const statusValue = String(row.status ?? row.monthKey ?? 'UNKNOWN');
                return (
                  <tr key={`${statusValue}-${index}`}>
                    <td>{String(row.employeeName ?? row.employeeId ?? '-')}</td>
                    <td>{String(row.attendanceDateKey ?? row.monthKey ?? '-')}</td>
                    <td><StatusBadge value={statusValue} /></td>
                    <td>{String(row.workedMinutes ?? row.totalWorkedMinutes ?? '-')}</td>
                    <td>{String(row.shortageMinutes ?? row.totalShortageMinutes ?? '-')}</td>
                    <td>{String(row.overtimeMinutes ?? row.totalOvertimeMinutes ?? '-')}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!loading && rows.length === 0 ? <p>No rows match the selected filters.</p> : null}
      </Card>
    </div>
  );
}
