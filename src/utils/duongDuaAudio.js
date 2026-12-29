const duongDuaModules = import.meta.glob('../assets/sound/duong-dua/*.{wav,mp3,ogg}', {
  eager: true,
  import: 'default',
});

const DUONG_DUA_LABELS = {
  '01_Bat_dau_Lets_Go': '01. Bắt đầu (Let’s Go - cũ)',
  '01_Bat_dau_OK_Lets_Go': '01. Bắt đầu (OK Let’s Go - mới)',
  '02_Nhat_vat_pham_Ting': '02. Nhặt vật phẩm (Ting)',
  '03_Nhat_vat_pham_Ting_don': '03. Nhặt vật phẩm (Ting đơn)',
  '04_Dam_don': '04. Đấm đơn',
  '05_Danh_nhau_4_cu_dam': '05. Đánh nhau (4 cú đấm - cũ)',
  '05_Danh_nhau_Boss': '05. Đánh nhau Boss (mới)',
  '06_Chon_sai_Buzzer': '06. Chọn sai / Phạt (Buzzer)',
  '07_Chuyen_canh_Vut': '07. Chuyển cảnh (Vút)',
  '08_Thua_cuoc_Keu_that_vong': '08. Thua cuộc (Kêu thất vọng)',
  '09_Bam_dang_ky_Click': '09. Bấm Click',
  '10_Chuong_thong_bao': '10. Chuông thông báo',
  '11_Phan_ung_Ah_Ah_Ah': '11. Phản ứng (Ah Ah Ah)',
  '12_Chien_thang_Ding_dong': '12. Chiến thắng (Ding dong - cũ)',
  '12_Chien_thang_Ting': '12. Chiến thắng (Ting - mới)',
  '13_Tra_loi_dung': '13. Trả lời đúng',
  '14_Thua_cuoc_Loi_game': '14. Thua cuộc (Lỗi game)',
  '15_Tang_cap': '15. Tăng cấp',
  '16_Jerry_Khoc': '16. Jerry khóc (Thua)',
};

export const DUONG_DUA_AUDIO_BY_ID = Object.fromEntries(
  Object.entries(duongDuaModules).map(([fp, url]) => {
    const id = fp.split('/').pop().replace(/\.[^.]+$/, '');
    return [id, url];
  })
);

export const DUONG_DUA_CLIPS = Object.entries(DUONG_DUA_AUDIO_BY_ID)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([id, url]) => ({
    id,
    label: DUONG_DUA_LABELS[id] || id,
    url,
  }));

export const DUONG_DUA_DEFAULTS = {
  start: '01_Bat_dau_OK_Lets_Go',
  pickPos: '02_Nhat_vat_pham_Ting',
  pickNeg: '06_Chon_sai_Buzzer',
  approach: '07_Chuyen_canh_Vut',
  fight: '05_Danh_nhau_Boss',
  win: '12_Chien_thang_Ting',
  lose: '16_Jerry_Khoc',
};

export function playDuongDuaClip(id, volume = 0.75) {
  const url = DUONG_DUA_AUDIO_BY_ID[id];
  if (!url) return null;
  try {
    const audio = new Audio(url);
    audio.volume = Math.max(0, Math.min(1, volume));
    audio.play().catch(() => {});
    return audio;
  } catch {
    return null;
  }
}
