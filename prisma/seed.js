import { PrismaClient, UserRole } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const admin = await prisma.user.upsert({
    where: { email: 'admin@test.local' },
    update: {
      displayName: 'Admin Test',
      role: UserRole.ADMIN,
      isActive: true,
    },
    create: {
      email: 'admin@test.local',
      displayName: 'Admin Test',
      role: UserRole.ADMIN,
      isActive: true,
    },
  });

  const hrUser = await prisma.user.upsert({
    where: { email: 'hr@test.local' },
    update: {
      displayName: 'HR Test',
      role: UserRole.HR_MANAGER,
      isActive: true,
    },
    create: {
      email: 'hr@test.local',
      displayName: 'HR Test',
      role: UserRole.HR_MANAGER,
      isActive: true,
    },
  });

  const departments = await Promise.all([
    prisma.department.upsert({
      where: { name: 'Operations' },
      update: { code: 'OPS' },
      create: { name: 'Operations', code: 'OPS' },
    }),
    prisma.department.upsert({
      where: { name: 'Customer Support' },
      update: { code: 'SUP' },
      create: { name: 'Customer Support', code: 'SUP' },
    }),
    prisma.department.upsert({
      where: { name: 'Administration' },
      update: { code: 'ADM' },
      create: { name: 'Administration', code: 'ADM' },
    }),
  ]);

  const [operations, support, administration] = departments;

  const devices = await Promise.all([
    prisma.device.upsert({
      where: { deviceCode: '1' },
      update: { name: 'Front Desk Reader', location: 'Main Lobby', isActive: true },
      create: {
        deviceCode: '1',
        name: 'Front Desk Reader',
        location: 'Main Lobby',
        isActive: true,
      },
    }),
    prisma.device.upsert({
      where: { deviceCode: '2' },
      update: { name: 'Back Office Reader', location: 'Back Office', isActive: true },
      create: {
        deviceCode: '2',
        name: 'Back Office Reader',
        location: 'Back Office',
        isActive: true,
      },
    }),
  ]);

  await Promise.all([
    prisma.employee.upsert({
      where: { fingerprintId: 'FP1001' },
      update: {
        name: 'Ayman Hassan',
        departmentId: operations.id,
        jobTitle: 'Supervisor',
        hireDate: new Date('2026-01-05'),
        isActive: true,
      },
      create: {
        fingerprintId: 'FP1001',
        name: 'Ayman Hassan',
        departmentId: operations.id,
        jobTitle: 'Supervisor',
        hireDate: new Date('2026-01-05'),
        isActive: true,
      },
    }),
    prisma.employee.upsert({
      where: { fingerprintId: 'FP1002' },
      update: {
        name: 'Sara Mahmoud',
        departmentId: operations.id,
        jobTitle: 'Coordinator',
        hireDate: new Date('2026-01-06'),
        isActive: true,
      },
      create: {
        fingerprintId: 'FP1002',
        name: 'Sara Mahmoud',
        departmentId: operations.id,
        jobTitle: 'Coordinator',
        hireDate: new Date('2026-01-06'),
        isActive: true,
      },
    }),
    prisma.employee.upsert({
      where: { fingerprintId: 'FP1003' },
      update: {
        name: 'Omar Khaled',
        departmentId: support.id,
        jobTitle: 'Operator',
        hireDate: new Date('2026-01-07'),
        isActive: true,
      },
      create: {
        fingerprintId: 'FP1003',
        name: 'Omar Khaled',
        departmentId: support.id,
        jobTitle: 'Operator',
        hireDate: new Date('2026-01-07'),
        isActive: true,
      },
    }),
    prisma.employee.upsert({
      where: { fingerprintId: 'FP1004' },
      update: {
        name: 'Nour Adel',
        departmentId: administration.id,
        jobTitle: 'Clerk',
        hireDate: new Date('2026-01-08'),
        isActive: true,
      },
      create: {
        fingerprintId: 'FP1004',
        name: 'Nour Adel',
        departmentId: administration.id,
        jobTitle: 'Clerk',
        hireDate: new Date('2026-01-08'),
        isActive: true,
      },
    }),
  ]);

  const reserveStaff = await prisma.employee.findFirst({
    where: {
      fingerprintId: null,
      name: 'Reserve Staff',
    },
  });

  if (reserveStaff) {
    await prisma.employee.update({
      where: { id: reserveStaff.id },
      data: {
        departmentId: operations.id,
        jobTitle: 'Floating Staff',
        hireDate: new Date('2026-01-09'),
        isActive: true,
      },
    });
  } else {
    await prisma.employee.create({
      data: {
        fingerprintId: null,
        name: 'Reserve Staff',
        departmentId: operations.id,
        jobTitle: 'Floating Staff',
        hireDate: new Date('2026-01-09'),
        isActive: true,
      },
    });
  }

  await prisma.systemSetting.upsert({
    where: { settingKey: 'attendance.required_daily_minutes' },
    update: {
      settingValue: 480,
      description: 'Default required minutes per day for attendance processing.',
      updatedById: admin.id,
    },
    create: {
      settingKey: 'attendance.required_daily_minutes',
      settingValue: 480,
      description: 'Default required minutes per day for attendance processing.',
      updatedById: admin.id,
    },
  });

  console.log('Seeded local environment successfully.');
  console.log({
    admin: admin.email,
    hr: hrUser.email,
    departments: departments.map((department) => department.name),
    devices: devices.map((device) => device.deviceCode),
  });
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
