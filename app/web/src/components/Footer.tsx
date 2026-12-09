import { Heart } from "lucide-react";

export function Footer() {
  return (
    <footer className="mt-12 border-t border-slate-200 bg-white">
      <div className="mx-auto max-w-6xl space-y-3 px-4 py-6 text-xs leading-relaxed text-slate-500">
        <p className="flex items-start gap-2 text-sm text-slate-700">
          <Heart className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
          <span>
            <strong>Dự án phi lợi nhuận hoàn toàn:</strong> miễn phí, không quảng cáo, không cần tài khoản, không thu
            thập dữ liệu. Tiến độ học chỉ lưu trong trình duyệt của bạn.
          </span>
        </p>
        <p>
          Danh sách tần suất từ:{" "}
          <a href="https://frequencylist.com" target="_blank" rel="noopener noreferrer" className="underline hover:text-slate-700">
            Frequency List
          </a>{" "}
          © Fabien Snauwaert, giấy phép{" "}
          <a
            href="https://creativecommons.org/licenses/by-nc-nd/4.0/"
            target="_blank"
            rel="noopener noreferrer"
            className="underline hover:text-slate-700"
          >
            CC BY-NC-ND 4.0
          </a>
          . Phát âm dựa trên{" "}
          <a
            href="http://www.speech.cs.cmu.edu/cgi-bin/cmudict"
            target="_blank"
            rel="noopener noreferrer"
            className="underline hover:text-slate-700"
          >
            CMU Pronouncing Dictionary
          </a>
          . Video và bài đọc thuộc về tác giả gốc; Ninety-Six chỉ dẫn link.
        </p>
      </div>
    </footer>
  );
}
