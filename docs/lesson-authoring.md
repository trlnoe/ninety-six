# Biên soạn & duyệt bài học

Mỗi bài học (unit) có một file `content/lessons/<unit-id>.yaml`. Đây là nơi duy nhất chứa nội dung dạy: nghĩa, câu ví dụ, hội thoại, nhiệm vụ nói và tài liệu. Bài nào chưa có file này sẽ hiện trên web là **"Đang biên soạn"**: chỉ có từ, câu ví dụ, trò chơi và link luyện nghe, không có hội thoại.

Bài mẫu để tham khảo: [`content/lessons/L1-U001-actions-1.yaml`](../content/lessons/L1-U001-actions-1.yaml).

## Duyệt một bài (giáo viên)

Mở file YAML, hoặc chạy web (`cd app/web && npm run dev`) rồi học thử bài đó. Kiểm tra:

1. **Nghĩa (`gloss_vi`)**: đúng nghĩa người Mỹ hay dùng nhất, không phải nghĩa đầu tiên trong từ điển.
2. **Câu ví dụ**: ngắn, đời thường, người Mỹ thật sự sẽ nói như vậy. Bản dịch là tiếng Việt tự nhiên.
3. **Hội thoại**: đọc to lên. Có giống hai người đang nói chuyện thật không? Có câu nào gượng ép chỉ để nhét từ vào không?
4. **Lưu ý (`note_vi`)**: có cảnh báo cho từ thô tục/lóng, bẫy phát âm, từ dễ nhầm.
5. **Nhiệm vụ nói**: người học trình độ này trả lời được không? Câu trả lời mẫu có đủ đơn giản không?
6. **Tài liệu**: link mở được, nhiệm vụ đi kèm cụ thể (nghe gì, nói gì sau đó).

Khi đã hài lòng, sửa `reviewed: false` thành `reviewed: true` **bằng tay**. Máy không bao giờ được tự bật cờ này (Hard Rule 5).

## Viết hoặc sửa một bài

Cấu trúc file:

```yaml
unit: L1-U001-actions-1          # phải trùng tên file
reviewed: false
title_vi / title_en / intro_vi   # tên tập và đoạn giới thiệu tình huống
cast: [Boy, Jake]                # tên nhân vật
names: [Chicago]                 # danh từ riêng khác (địa danh, quốc tịch…)
extra_vocab: {towel: "khăn tắm"} # từ khó ngoài bài, có nghĩa tiếng Việt
words:                           # MỖI từ của unit một mục
  be|v: {gloss_vi, note_vi?, chunks, example, example_vi, dialogue_exempt?, accepted?}
dialogues:                       # 1–4 đoạn, mỗi đoạn 6–16 câu
  - {title_vi, title_en, situation_vi, lines: [{speaker, en, vi}]}
missions:                        # ≥ 3 nhiệm vụ nói về bản thân người học
  - {prompt_vi, prompt_en, targets: [id, id], sample}
resources:                       # ≥ 3 tài liệu, mỗi cái có nhiệm vụ
  - {title, url, kind, source, task_vi, targets}
```

Sau khi sửa, chạy:

```bash
make check-lessons            # kiểm tra chất lượng, chỉ ra từng lỗi
make units drills export      # đưa bài lên web
make test
```

### Những gì máy kiểm tra tự động

- Mỗi từ của unit có nghĩa, câu ví dụ (chứa đúng từ đó, 4–20 từ) và bản dịch.
- Mỗi từ xuất hiện ít nhất một lần trong hội thoại. Riêng từ thô tục (`flags: offensive`) có thể đặt `dialogue_exempt: true`, khi đó bắt buộc có `note_vi`.
- Mọi câu hội thoại đều có bản dịch, không quá 28 từ.
- `accepted` (tuỳ chọn): những cách nói khác cũng đúng của câu ví dụ, để game Đấu câu chấm đúng khi người học viết khác câu mẫu. Ví dụ câu mẫu "Look at that dog! It's so big." thì có thể thêm `accepted: ["Look at that dog! It is so big."]`. Mỗi câu được kiểm tra như câu ví dụ: chứa đúng từ đó, 4–20 từ, nằm trong giới hạn từ vựng, và không trùng câu mẫu.
- **Giới hạn từ vựng:** ngoài từ của bài, tên riêng và số, chỉ dùng từ trong nhóm 2.000 từ thông dụng nhất (L1), 3.500 (L2) hoặc 5.062 (L3). Cần từ khó hơn thì khai báo trong `extra_vocab` kèm nghĩa; người học sẽ thấy danh sách này.
- Tài liệu có URL hợp lệ, `kind` thuộc `pronunciation | search | article | video | podcast`, và có `task_vi`.

### Quy tắc về tài liệu

Không lưu nội dung của bên thứ ba, chỉ lưu link (Hard Rule 4). Chỉ dùng link chắc chắn tồn tại:

- YouGlish: `https://youglish.com/pronounce/<cụm từ>/english/us`, để nghe người thật nói cụm từ đó.
- Trang tìm kiếm YouTube: `https://www.youtube.com/results?search_query=...`
- VOA Learning English, Simple English Wikipedia.
- Link video cụ thể chỉ khi bạn đã tự mở và xem. Ghi ngày kiểm tra vào `checked_at`.

## Sinh bài bằng AI

`make lessons ARGS="--level L1 --limit 5"` dùng LLM đã cấu hình trong `pipeline/lib/llm.py` để viết bài cho các unit còn thiếu. Lỗi của máy kiểm tra được gửi lại cho LLM sửa, tối đa 3 lần. Bài đạt mới được ghi vào `content/lessons/`. Bài vẫn trượt được lưu ở `.cache/lesson_drafts/` kèm danh sách lỗi, để người biên soạn sửa nốt bằng tay. Bài do AI viết luôn có `reviewed: false` và vẫn phải được giáo viên duyệt.
