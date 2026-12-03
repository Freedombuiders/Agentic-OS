/** Lỗi có mã HTTP; route chuyển thẳng thành { error }. */
export class BrainError extends Error {
  constructor(
    message: string,
    public status: 400 | 403 | 404 | 409 | 413 = 400,
  ) {
    super(message);
  }
}
