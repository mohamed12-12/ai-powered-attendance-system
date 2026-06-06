export interface EmployeeRecord {
  id: string;
  fingerprintId: string | null;
  name: string;
  departmentId: string | null;
  jobTitle: string | null;
  hireDate: Date | null;
  isActive: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface CreateEmployeeInput {
  name: string;
  fingerprintId?: string | null;
  departmentId?: string | null;
  jobTitle?: string | null;
  hireDate?: string | Date | null;
  isActive?: boolean;
}

export interface UpdateEmployeeInput {
  name?: string;
  fingerprintId?: string | null;
  departmentId?: string | null;
  jobTitle?: string | null;
  hireDate?: string | Date | null;
  isActive?: boolean;
}
