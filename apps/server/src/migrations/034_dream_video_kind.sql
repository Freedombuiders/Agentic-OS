-- Dream 100: bài đăng là video hay bài viết (chữ/ảnh). NULL = bản cũ chưa biết, đoán theo nền tảng + thời lượng (contentKindOf).
ALTER TABLE dream_videos ADD COLUMN is_video INTEGER;
