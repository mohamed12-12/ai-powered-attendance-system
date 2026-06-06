'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { fetchBinary, fetchJson } from '@/lib/client-api';
import { Button, Card, Input, SectionTitle, StatusBadge } from '@/components/ui';
import { formatDate } from '@/lib/date-client';

type UploadBatch = {
  id: string;
  fileName: string;
  fileType: string;
  status: string;
  totalRows: number;
  validRows: number;
  errorRows: number;
  duplicateRows: number;
  createdAt?: string;
};

export function UploadsClient() {
  const allowedExtensions = ['csv', 'txt', 'dat', 'xlsx'];
  const [batches, setBatches] = useState<UploadBatch[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [uploadedById, setUploadedById] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');

  const loadBatches = async () => {
    setLoading(true);
    setMessage('');
    try {
      const response = await fetchJson<{ data: UploadBatch[] }>('/api/uploads');
      setBatches(response.data);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Unable to load uploads.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadBatches();
  }, []);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!file) {
      setMessage('Choose a file first. CSV, TXT, DAT, and XLSX are supported.');
      return;
    }

    const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (!allowedExtensions.includes(extension)) {
      setMessage('Unsupported file type. Please upload a CSV, TXT, DAT, or XLSX file.');
      return;
    }

    setSubmitting(true);
    setMessage('');
    try {
      const formData = new FormData();
      formData.append('file', file);
      if (uploadedById.trim()) {
        formData.append('uploadedById', uploadedById.trim());
      }

      await fetchBinary('/api/uploads', { method: 'POST', body: formData });

      setMessage('File uploaded and processed.');
      setFile(null);
      setUploadedById('');
      await loadBatches();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="page-stack">
      <SectionTitle
        title="Uploads"
        description="Upload attendance files and review processing outcomes."
      />

      <Card>
        <form className="form-inline" onSubmit={submit}>
          <Input type="file" accept=".csv,.txt,.dat,.xlsx" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          <Input
            placeholder="Uploaded by user ID"
            value={uploadedById}
            onChange={(e) => setUploadedById(e.target.value)}
          />
          <Button type="submit" disabled={submitting || !file}>
            {submitting ? 'Uploading...' : 'Upload file'}
          </Button>
        </form>
        <p className="help-text">{file ? `Selected file: ${file.name}` : 'Select a CSV, TXT, or XLSX file to begin.'}</p>
        {message ? <p className="help-text">{message}</p> : null}
      </Card>

      <Card>
        <h3>Recent batches</h3>
        {loading ? <p>Loading batches...</p> : null}
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>File</th>
                <th>Status</th>
                <th>Rows</th>
                <th>Created</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {batches.map((batch) => (
                <tr key={batch.id}>
                  <td>{batch.fileName}</td>
                  <td><StatusBadge value={batch.status} /></td>
                  <td>{batch.validRows}/{batch.totalRows}</td>
                  <td>{formatDate(batch.createdAt ?? null)}</td>
                  <td><Link href={`/uploads/${batch.id}`}>Open</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!loading && batches.length === 0 ? <p>No uploads yet. Upload a file to start the workflow.</p> : null}
      </Card>
    </div>
  );
}
