import { AssemblyError } from '../types';

export class AssemblerError extends Error {
  constructor(
    public readonly line: number,
    message: string,
    public readonly column: number | null = null,
  ) {
    super(message);
  }

  toAssemblyError(severity: 'error' | 'warning' = 'error'): AssemblyError {
    return { line: this.line, column: this.column, message: this.message, severity };
  }
}
