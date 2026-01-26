export class ViewbundleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ViewbundleError";
  }
}

export class BadMagicError extends ViewbundleError {
  constructor() {
    super("viewbundle: bad magic");
    this.name = "BadMagicError";
  }
}

export class BadVersionError extends ViewbundleError {
  constructor() {
    super("viewbundle: unsupported version");
    this.name = "BadVersionError";
  }
}

export class TooLargeError extends ViewbundleError {
  Field: string;
  Size: number;
  Limit: number;

  constructor(field: string, size: number, limit: number) {
    super(`viewbundle: field too large: ${field} size=${size} limit=${limit}`);
    this.name = "TooLargeError";
    this.Field = field;
    this.Size = size;
    this.Limit = limit;
  }
}

export class CorruptError extends ViewbundleError {
  constructor(msg = "viewbundle: corrupt encoding") {
    super(msg);
    this.name = "CorruptError";
  }
}

export class CodecError extends ViewbundleError {
  Codec?: number;
  constructor(codec?: number) {
    super(codec == null ? "viewbundle: unknown codec" : `viewbundle: unknown codec: ${codec}`);
    this.name = "CodecError";
    this.Codec = codec;
  }
}

export class MismatchError extends ViewbundleError {
  constructor() {
    super("viewbundle: lens count mismatch");
    this.name = "MismatchError";
  }
}

export class DecompressedTooLargeError extends ViewbundleError {
  constructor() {
    super("viewbundle: decompressed lens blob too large");
    this.name = "DecompressedTooLargeError";
  }
}
