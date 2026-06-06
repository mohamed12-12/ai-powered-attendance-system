import { ValidationError } from '../shared/errors';
import type { FileValidationIssue, ParsedUploadFile, UploadFileType } from './uploads.types';
import { REQUIRED_HEADERS, SUPPORTED_HEADERS } from './upload-parser.utils';

const supportedFileTypes = new Set<UploadFileType>(['csv', 'txt', 'dat', 'xlsx']);

export class FileValidationService {
  validateFileName(fileName: string): UploadFileType {
    const normalized = fileName.trim().toLowerCase();
    const extension = normalized.split('.').pop() as UploadFileType | undefined;

    if (!extension || !supportedFileTypes.has(extension)) {
      throw new ValidationError('Unsupported file type. Use csv, txt, dat, or xlsx.');
    }

    return extension;
  }

  validateParsedFile(file: ParsedUploadFile): FileValidationIssue[] {
    const issues: FileValidationIssue[] = [];

    if (file.rows.length === 0) {
      issues.push({
        errorType: 'INVALID_ROW_FORMAT',
        message: 'The uploaded file does not contain any attendance rows.',
      });
    }

    const headers = new Set(file.headers);

    for (const requiredHeader of REQUIRED_HEADERS) {
      if (!headers.has(requiredHeader)) {
        issues.push({
          errorType: 'INVALID_ROW_FORMAT',
          message: `Missing required column "${requiredHeader}".`,
        });
      }
    }

    const hasFingerprint = headers.has('fingerprint_id');
    const hasEmployee = headers.has('employee_id');
    if (!hasFingerprint && !hasEmployee && file.fileType !== 'dat') {
      issues.push({
        errorType: 'MISSING_REQUIRED_FIELD',
        message: 'The file must include either fingerprint_id or employee_id.',
      });
    }

    for (const header of headers) {
      if (!SUPPORTED_HEADERS.has(header)) {
        issues.push({
          errorType: 'INVALID_ROW_FORMAT',
          message: `Unsupported column "${header}" found in upload file.`,
        });
      }
    }

    return issues;
  }
}
