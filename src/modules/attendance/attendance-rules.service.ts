import type { PrismaGateway } from '../shared/prisma-gateway';
import { dateKeyToUtcDate, toCairoDateKey } from './attendance-date.utils';
import type { AttendanceCalendarContext } from './attendance.types';

const REQUIRED_DAILY_MINUTES_KEY = 'attendance.required_daily_minutes';
const DEFAULT_REQUIRED_DAILY_MINUTES = 480;
const HOLIDAY_COUNTRY_CODE = 'EG';

const parseRequiredMinutes = (value: unknown): number | null => {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return Math.floor(value);
  }

  if (typeof value === 'string') {
    const parsed = Number(value);
    if (Number.isFinite(parsed) && parsed > 0) {
      return Math.floor(parsed);
    }
  }

  if (value && typeof value === 'object' && 'value' in value) {
    const nested = (value as { value?: unknown }).value;
    return parseRequiredMinutes(nested);
  }

  return null;
};

export class AttendanceRulesService {
  constructor(private readonly prisma: PrismaGateway) {}

  async getRequiredDailyMinutes(): Promise<number> {
    const setting = await this.prisma.systemSetting.findUnique({
      where: { settingKey: REQUIRED_DAILY_MINUTES_KEY },
    });

    if (!setting) {
      return DEFAULT_REQUIRED_DAILY_MINUTES;
    }

    return parseRequiredMinutes(setting.settingValue) ?? DEFAULT_REQUIRED_DAILY_MINUTES;
  }

  async getCalendarContext(dateKeys: string[]): Promise<AttendanceCalendarContext> {
    const requiredMinutes = await this.getRequiredDailyMinutes();
    const holidayDateKeys = await this.getHolidayDateKeys(dateKeys);

    return { requiredMinutes, holidayDateKeys };
  }

  async getHolidayDateKeys(dateKeys: string[]): Promise<Set<string>> {
    if (dateKeys.length === 0) {
      return new Set();
    }

    const holidays = await this.prisma.holiday.findMany({
      where: {
        countryCode: HOLIDAY_COUNTRY_CODE,
        holidayDate: {
          in: dateKeys.map(dateKeyToUtcDate),
        },
      },
    });

    return new Set((holidays as Array<{ holidayDate: Date }>).map((holiday) => toCairoDateKey(holiday.holidayDate)));
  }
}
