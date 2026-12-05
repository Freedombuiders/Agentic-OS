// Lỗi chung của phòng Bluewind (route trả { error } với status này).
export class BwError extends Error {
  constructor(message: string, public status: 400 | 404 | 409 | 502 = 400) {
    super(message);
  }
}
