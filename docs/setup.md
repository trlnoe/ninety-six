# Hướng dẫn cài đặt & chạy môi trường (Setup Note)

## 1. Conda Environment (`ninety-six`)
Môi trường Python 3.12 được tạo bằng Miniconda tại `/workspace/binhtlh/miniconda3`:

```bash
# Kích hoạt môi trường
conda activate ninety-six

# (Nếu cần tạo lại từ đầu)
conda create -y -n ninety-six python=3.12
conda activate ninety-six
pip install -e ".[dev]"
```

## 2. Chạy Pipeline dữ liệu
Đảm bảo file `data/raw/Frequency_List.xlsx` đã có mặt (không commit lên git).

```bash
conda activate ninety-six

# Bước 1: Làm sạch danh sách 5.062 từ -> data/interim/words.parquet
make clean

# Bước 2: Gắn IPA/trọng âm (CMUdict) + nghĩa VI + câu ví dụ ràng buộc + chunks
make enrich

# Bước 3-5: Phân cụm L1, tạo bài học mẫu, sinh bài tập nói & xuất JSON cho web
make cluster
make units
make drills
make export

# Chạy toàn bộ test kiểm tra 5.062 từ & ràng buộc ví dụ
make test
```

## 3. Chạy Web App (`app/web`)
```bash
cd app/web
npm install
npm run dev
npm test   # test phần logic của web (Vitest)
```
Mở trình duyệt tại `http://localhost:3000`.
