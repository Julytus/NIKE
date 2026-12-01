/**
 * Tên → slug cho URL `/t/<slug>` (plan quan-ly-giay §6.3): bỏ dấu, chữ thường, ký tự khác chữ / số thành "-",
 * gộp "-" liên tiếp, cắt "-" đầu và cuối.
 */
export function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
