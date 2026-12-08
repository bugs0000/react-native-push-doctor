/** Error thrown by the native-backed calls. No imports: the jest mock re-exports it. */
export class PushDoctorError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
    this.name = 'PushDoctorError';
  }
}
