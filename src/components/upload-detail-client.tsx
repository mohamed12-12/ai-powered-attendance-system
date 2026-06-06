'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { fetchJson } from '@/lib/client-api';
import { Button, Card, Input, SectionTitle, StatusBadge } from '@/components/ui';
import { formatDate } from '@/lib/date-client';

type Batch = {
  id: string;
  fileName: string;
  fileType: string;
  status: string;
  totalRows: number;
  validRows: number;
  errorRows: number;
  duplicateRows: number;
  createdAt?: string;
  completedAt?: string | null;
};

type UnknownFingerprint = {
  fingerprintId: string;
  batchPunchCount: number;
  status: string;
  firstSeenAt: string;
  lastSeenAt: string;
};

type Employee = { id: string; name: string };

export function UploadDetailClient({ batchId }: { batchId: string }) {
  const [batch, setBatch] = useState<Batch | null>(null);
  const [unknowns, setUnknowns] = useState<UnknownFingerprint[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');

  const load = async () => {
    setLoading(true);
    setStatusMessage('');
    try {
      const [batchRes, unknownRes, employeeRes] = await Promise.all([
        fetchJson<{ data: Batch }>(`/api/uploads/${batchId}`),
        fetchJson<{ data: UnknownFingerprint[] }>(`/api/unknown-fingerprints?batchId=${batchId}`),
        fetchJson<{ data: Employee[] }>('/api/employees'),
      ]);
      setBatch(batchRes.data);
      setUnknowns(unknownRes.data);
      setEmployees(employeeRes.data);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Unable to load batch details.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [batchId]);

  const needsMapping = useMemo(() => batch?.status === 'NEEDS_MAPPING', [batch?.status]);

  const processBatch = async () => {
    setProcessing(true);
    setStatusMessage('');
    try {
      const response = await fetchJson<{ data: { status: string } }>(`/api/uploads/${batchId}/process`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({}),
      });
      setStatusMessage(`Processing finished: ${response.data.status}`);
      await load();
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Processing failed.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="page-stack">
      <SectionTitle
        title={`Batch ${batchId}`}
        description="Review upload status, unknown fingerprints, and processing controls."
        action={<Link className="ui-button secondary" href="/uploads">Back to uploads</Link>}
      />

      {statusMessage ? <Card><p className="help-text">{statusMessage}</p></Card> : null}

      <div className="grid-two">
        <Card>
          <h3>Batch summary</h3>
          {loading ? <p>Loading batch...</p> : null}
          {batch ? (
            <div className="detail-list">
              <div><span>File</span><strong>{batch.fileName}</strong></div>
              <div><span>Status</span><StatusBadge value={batch.status} /></div>
              <div><span>Total rows</span><strong>{batch.totalRows}</strong></div>
              <div><span>Valid rows</span><strong>{batch.validRows}</strong></div>
              <div><span>Errors</span><strong>{batch.errorRows}</strong></div>
              <div><span>Duplicates</span><strong>{batch.duplicateRows}</strong></div>
              <div><span>Created</span><strong>{formatDate(batch.createdAt ?? null)}</strong></div>
              <div><span>Completed</span><strong>{formatDate(batch.completedAt ?? null)}</strong></div>
            </div>
          ) : null}
          <div className="button-row">
            <Button onClick={processBatch} disabled={processing || needsMapping || batch?.status !== 'READY_TO_PROCESS'}>
              {processing ? 'Processing...' : 'Process batch'}
            </Button>
            <Link className="ui-button secondary" href={`/unknown-fingerprints?batchId=${batchId}`}>
              Review unknown fingerprints
            </Link>
          </div>
          {!loading && batch?.status !== 'READY_TO_PROCESS' ? (
            <p className="help-text">
              {batch?.status === 'NEEDS_MAPPING'
                ? 'Resolve or ignore unknown fingerprints before processing.'
                : 'Processing is available when the batch is READY_TO_PROCESS.'}
            </p>
          ) : null}
        </Card>

        <Card>
          <h3>Unknown fingerprints</h3>
          <div className="list-stack">
            {unknowns.map((entry) => (
              <div key={entry.fingerprintId} className="data-row">
                <div>
                  <strong>{entry.fingerprintId}</strong>
                  <p>{entry.batchPunchCount} punches</p>
                </div>
                <StatusBadge value={entry.status} />
              </div>
            ))}
            {!loading && unknowns.length === 0 ? <p>No unresolved fingerprints remain.</p> : null}
          </div>
        </Card>
      </div>
    </div>
  );
}
