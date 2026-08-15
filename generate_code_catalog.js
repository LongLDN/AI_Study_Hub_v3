const fs = require('fs');
const path = require('path');
const root = process.argv[2] ? path.resolve(process.argv[2]) : __dirname;
const outputPath = process.argv[3]
  ? path.resolve(process.argv[3])
  : path.join(root, 'CODE_CATALOG_VI.md');
const walk = (dir, ext) => !fs.existsSync(dir) ? [] : fs.readdirSync(dir, {withFileTypes:true}).flatMap(x => {
  const p = path.join(dir, x.name);
  if (x.isDirectory()) return /node_modules|target|dist|build|pytest-cache|\.venv|venv|__pycache__/.test(p) ? [] : walk(p, ext);
  return ext.includes(path.extname(p)) ? [p] : [];
});
const rel = p => path.relative(root,p).replaceAll('\\','/');
const status = {GET:'200',POST:'200/201',PUT:'200/204',PATCH:'200/204',DELETE:'200/204'};
const person = (r, fn='', py=false) => {
  r=r.toLowerCase(); fn=fn.toLowerCase();
  if(py) return r.includes('quiz') ? 3 : 1;
  if(r.includes('/trash') || /trash|purge|restore/.test(fn)) return 2;
  if(r.startsWith('/api/admin/plans') || r.includes('/subscription') || r.includes('/billing-history') || r.endsWith('/plan') || /subscription|renewal|migrateversion/.test(fn)) return 2;
  if(r.startsWith('/api/auth') || r.startsWith('/api/users')) return 2;
  if(r.startsWith('/api/practice-tests') || r.includes('/practice-tests') || r.includes('/practice-review')) return 3;
  if(r.includes('/share') || fn.includes('share')) return 3;
  if(r.startsWith('/api/chat') || r.includes('summarize') || r.includes('summary')) return 1;
  if(r.startsWith('/api/admin') || r.startsWith('/api/payment')) return 4;
  return 5;
};
const javaFiles=walk(path.join(root,'backend-java','src','main','java'),['.java']);
const pyFiles=walk(path.join(root,'backend-python'),['.py']);
const frontFiles=walk(path.join(root,'frontend','src'),['.js','.jsx']);
const endpoints=[], types=[];
for(const file of javaFiles){
  const text=fs.readFileSync(file,'utf8');
  const base=(text.match(/@RequestMapping\s*\(\s*(?:value\s*=\s*)?"([^"]+)"/)||[])[1]||'';
  for(const m of text.matchAll(/^\s*(?:public\s+)?(?:static\s+)?(?:final\s+)?(class|interface|enum|record)\s+(\w+)/gm))types.push([m[1],m[2],rel(file)]);
  const re=/@(Get|Post|Put|Patch|Delete)Mapping\s*(?:\(\s*(?:value\s*=\s*)?"([^"]*)"(?:[^)]*)\))?([\s\S]{0,800}?)(?:public|protected|private)\s+(?:[\w<>, ?\[\].]+\s+)(\w+)\s*\(/g;
  for(const m of text.matchAll(re)){
    const tail=m[3], inputs=[]; const body=tail.match(/@RequestBody\s+(?:@\w+\s+)*([\w<>?,.]+)/); if(body)inputs.push('body:'+body[1]);
    for(const x of tail.matchAll(/@(PathVariable|RequestParam)[^,\n)]*?\s+[\w<>?,.]+\s+(\w+)/g))inputs.push((x[1]==='PathVariable'?'path:':'query:')+x[2]);
    endpoints.push({method:m[1].toUpperCase(),route:(base+(m[2]||'')).replace(/\/+/g,'/')||'/',fn:m[4],input:inputs.join(', ')||'—',file:rel(file),py:false});
  }
}
for(const file of pyFiles){
  const text=fs.readFileSync(file,'utf8'); const prefix=(text.match(/APIRouter\s*\([^)]*prefix\s*=\s*["']([^"']+)/s)||[])[1]||'';
  for(const m of text.matchAll(/^class\s+(\w+)/gm))types.push(['class',m[1],rel(file)]);
  for(const m of text.matchAll(/@(app|router)\.(get|post|put|patch|delete)\s*\(\s*["']([^"']+)["'][\s\S]{0,500}?\n(?:async\s+)?def\s+(\w+)\s*\(/g))endpoints.push({method:m[2].toUpperCase(),route:(prefix+m[3]).replace(/\/+/g,'/'),fn:m[4],input:'Pydantic schema',file:rel(file),py:true});
}
const ui=frontFiles.map(file=>{const t=fs.readFileSync(file,'utf8');const names=[...t.matchAll(/^(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s+(\w+)|^class\s+(\w+)|^(?:export\s+)?const\s+(\w+)\s*=\s*(?:async\s*)?\(/gm)].map(m=>m[1]||m[2]||m[3]);return [rel(file),[...new Set(names)]]}).filter(x=>x[1].length);
const methodMeaning = (name) => {
  const n = name.toLowerCase();
  if (name === 'main' || name === '__init__') return 'Khởi tạo/chạy điểm vào của thành phần.';
  if (/^(get|find|list|load|read|fetch|view|preview|status)/.test(n)) return 'Đọc, truy vấn hoặc lấy dữ liệu/trạng thái.';
  if (/^(create|add|register|upload|save|insert|generate|send|submit|ask)/.test(n)) return 'Tạo, lưu hoặc thực thi nghiệp vụ mới.';
  if (/^(update|set|change|edit|approve|reject|mark|restore|migrate)/.test(n)) return 'Cập nhật trạng thái hoặc dữ liệu hiện có.';
  if (/^(delete|remove|clear|purge|revoke|cancel)/.test(n)) return 'Xóa, thu hồi hoặc hủy dữ liệu/trạng thái.';
  if (/^(validate|check|verify|authorize|authenticate|has)/.test(n)) return 'Kiểm tra tính hợp lệ, xác thực hoặc quyền.';
  if (/^(map|to|from|convert|normalize|format|parse)/.test(n)) return 'Chuyển đổi hoặc chuẩn hóa dữ liệu.';
  if (/^(handle|on|process)/.test(n)) return 'Xử lý sự kiện hoặc điều phối một tác vụ.';
  return 'Hàm hỗ trợ nghiệp vụ nội bộ của thành phần.';
};
const classMeaning = (kind, name, file) => {
  const n = name.toLowerCase(), f = file.toLowerCase();
  if (n.endsWith('controller')) return 'Nhận HTTP request và điều phối API.';
  if (n.endsWith('service') || n.endsWith('serviceimpl')) return 'Chứa quy tắc và luồng nghiệp vụ.';
  if (n.endsWith('repository')) return 'Truy vấn/lưu dữ liệu với database.';
  if (f.includes('/entity/') || f.includes('/entity\\')) return 'Entity ánh xạ dữ liệu lưu trữ và quan hệ database.';
  if (f.includes('/dto/') || f.includes('/schemas/')) return 'DTO/schema xác thực và truyền dữ liệu request/response.';
  if (f.includes('/config/') || f.includes('/security/')) return 'Cấu hình hạ tầng, xác thực hoặc bảo mật.';
  if (f.includes('/exception/')) return 'Biểu diễn và chuẩn hóa lỗi nghiệp vụ.';
  if (n.includes('client') || n.includes('embedder') || n.includes('store') || n.includes('chunk')) return 'Adapter/xử lý hạ tầng AI hoặc dữ liệu.';
  return `${kind} phục vụ ${name.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()}.`;
};
const methodsFor = (kind, file) => {
  const text = fs.readFileSync(path.join(root, file), 'utf8');
  const names = new Set();
  if (file.endsWith('.py')) {
    for (const m of text.matchAll(/^\s+(?:async\s+)?def\s+(\w+)\s*\(/gm)) names.add(m[1]);
  } else {
    const declared = /^\s*(?:public|protected|private)\s+(?:(?:static|final|synchronized|abstract|default)\s+)*(?:[\w<>, ?\[\].]+)\s+(\w+)\s*\([^;{}]*\)\s*(?:\{|;)/gm;
    for (const m of text.matchAll(declared)) if (m[1] !== m[1].toUpperCase()) names.add(m[1]);
    if (kind === 'interface') {
      const contract = /^\s*(?:(?:default|static)\s+)*(?:[\w<>, ?\[\].]+)\s+(\w+)\s*\([^;{}]*\)\s*;/gm;
      for (const m of text.matchAll(contract)) if (m[1] !== m[1].toUpperCase()) names.add(m[1]);
    }
    if (!names.size && /@(Data|Getter|Setter|Builder)/.test(text)) return 'Getter/setter/constructor do Lombok sinh tự động.';
  }
  return names.size ? [...names].map((name) => `\`${name}()\` — ${methodMeaning(name)}`).join('<br>') : 'Không có method khai báo trực tiếp.';
};
const title={1:'Người 1 — AI Chat Core',2:'Người 2 — Landing/Auth/Profile/Settings/Trash/Plan–Subscription',3:'Người 3 — Quiz/SQL/Sharing/Search',4:'Người 4 — Admin/Payment',5:'Người 5 — Student Library/Document'};
const brief={
  1:'Chat, RAG, source reference, AI summary, Python LLM/vector store. Chỉ dùng context document mà user có quyền; lưu message, source và usage.',
  2:'Đăng ký/đăng nhập/xác minh/reset mật khẩu, profile/settings/session; Trash (soft-delete/restore/purge) và toàn bộ Plan/Subscription/quota/renewal/version.',
  3:'Sinh/làm/chấm quiz, lưu tiến độ, review câu hỏi; chia sẻ document theo user/link và search. Không trả đáp án đúng trước submit.',
  4:'Dashboard và vận hành ADMIN; PayOS, payment history, AI provider config và storage. Webhook phải xác minh và idempotent.',
  5:'Semester/Subject/UserSubject, thư viện, upload/preview/download/visibility document, comment và notification. R2 giữ file, SQL giữ metadata.'
 };
const table=rows=>`| Method | Endpoint | Input | Success | Access | Handler | File |\n|---|---|---|---|---|---|---|\n${rows.sort((a,b)=>a.route.localeCompare(b.route)||a.method.localeCompare(b.method)).map(e=>`| ${e.method} | \`${e.route}\` | ${e.input} | ${status[e.method]} | ${e.py?'Internal Java→Python':e.route.startsWith('/api/admin')?'ADMIN':e.route.startsWith('/api/auth')?'Public':'JWT + owner/share check'} | \`${e.fn}()\` | \`${e.file}\` |`).join('\n')}`;
let out='# AI Study Hub — Code Catalog và đặc tả nghiệp vụ\n\n> Tái sinh từ mã nguồn hiện tại tại `'+root.replaceAll('\\\\','/')+'`. Trash và Plan/Subscription được phân cho Người 2 theo yêu cầu.\n\n## Kiến trúc\n\n`React/Vite → Spring Boot → SQL Server / Cloudflare R2`\n\n`React/Vite → Spring Boot → FastAPI AI → embedding/vector store/LLM`\n\n## 5 feature và API Method\n\n';
for(const id of [1,2,3,4,5]){const rows=endpoints.filter(e=>person(e.route,e.fn,e.py)===id);out+=`### Phần ${id}: ${title[id]}\n\n${brief[id]}\n\n**Luồng chuẩn:** UI → service frontend → controller → service/repository → SQL/R2/Python → response. Mọi request bảo vệ đều qua JWT và kiểm tra role/quyền sở hữu.\n\n**API Method (${rows.length})**\n\n${table(rows)}\n\n`;}
out+='## Class/interface/enum/record — vai trò và method\n\n> Chỉ liệt kê method được khai báo trực tiếp trong source. Getter/setter/constructor Lombok được ghi riêng khi không có method tường minh.\n\n| Kiểu | Tên | Vai trò | Method và ý nghĩa | File |\n|---|---|---|---|---|\n'+types.sort((a,b)=>a[2].localeCompare(b[2])||a[1].localeCompare(b[1])).map(x=>`| ${x[0]} | \`${x[1]}\` | ${classMeaning(x[0],x[1],x[2])} | ${methodsFor(x[0],x[2])} | \`${x[2]}\` |`).join('\n');
out+='\n\n## Frontend module/component\n\n| File | Thành phần |\n|---|---|\n'+ui.sort((a,b)=>a[0].localeCompare(b[0])).map(x=>`| \`${x[0]}\` | ${x[1].map(n=>'`'+n+'`').join(', ')} |`).join('\n');
out+='\n\n## Quy tắc lỗi và bảo mật\n\n- 400: input sai; 401: chưa xác thực; 403: không có quyền; 404: không có dữ liệu; 409: xung đột; 429: quota/rate limit; 5xx: lỗi server hoặc AI.\n- Frontend guard không thay thế backend authorization. Password/API key/payment secret không được trả plaintext.\n- Document đã soft-delete không xuất hiện trong library/share/public; purge xóa vĩnh viễn.\n';
out+='\n\n## Câu hỏi hội đồng có thể hỏi\n\n### Câu hỏi chung\n\n1. Dự án giải quyết vấn đề gì và người dùng chính là ai?\n2. Vì sao kiến trúc tách React, Spring Boot và FastAPI Python?\n3. Luồng một request từ giao diện đến database diễn ra như thế nào?\n4. JWT được tạo, gửi và kiểm tra ở đâu? Vì sao RoleGate frontend không đủ để bảo mật?\n5. File lưu ở Cloudflare R2 còn metadata lưu ở SQL Server có lợi ích gì?\n6. Hãy trình bày quan hệ giữa User, Subject, Document, ChatSession, Quiz và Payment.\n7. Hệ thống trả những HTTP status nào khi input sai, không đăng nhập, không có quyền, không tìm thấy và vượt quota?\n8. Nếu backend Java hoạt động nhưng Python AI bị lỗi thì tính năng nào còn dùng được và UI phản hồi thế nào?\n9. Dữ liệu nhạy cảm nào không được trả về API hoặc ghi log?\n10. Nếu có thêm thời gian, nhóm sẽ ưu tiên cải thiện vấn đề gì?\n\n### Người 1 — AI Chat Core\n\n1. RAG là gì, vì sao không chỉ gửi câu hỏi trực tiếp cho LLM?\n2. Hãy mô tả luồng: user hỏi AI → truy hồi tài liệu → trả answer/source.\n3. Chunk size và overlap có ý nghĩa gì?\n4. Làm sao đảm bảo AI không đọc tài liệu của người khác?\n5. AI cache có thể gây rò rỉ dữ liệu không? Cache key cần gồm gì?\n6. Vì sao phải lưu AI usage log?\n7. Khi LLM timeout hoặc API key sai thì hệ thống xử lý và hiển thị thế nào?\n8. Summary chạy đồng bộ hay bất đồng bộ? Event/job có vai trò gì?\n9. KEY AI được ưu tiên từ Admin hay `.env`?\n\n### Người 2 — Auth, Trash và Plan/Subscription\n\n1. Password được lưu theo cách nào? Vì sao không mã hóa thuận nghịch?\n2. JWT khác token xác minh email/reset password thế nào?\n3. Làm sao ngăn reset token bị dùng lại?\n4. Google Login xử lý user chưa tồn tại thế nào?\n5. Soft-delete, Restore và Purge khác nhau ra sao?\n6. Vì sao file đã soft-delete không được xuất hiện trong Library/Share/Public?\n7. Trash cleanup job làm gì khi file quá thời gian lưu?\n8. Plan khác Plan Version thế nào? Vì sao không sửa trực tiếp version cũ?\n9. Quota storage/quiz được kiểm tra tại frontend hay backend?\n10. Hủy subscription có xóa payment history không?\n11. Auto-renewal và migration subscriber hoạt động thế nào?\n\n### Người 3 — Quiz, SQL, Sharing và Search\n\n1. Luồng sinh quiz từ tài liệu đến màn hình làm bài là gì?\n2. Làm sao không lộ đáp án đúng trước khi người dùng submit?\n3. Save progress khác Submit thế nào? Submit lặp hai lần xử lý ra sao?\n4. Điểm quiz được tính và lưu vào bảng nào?\n5. Review queue có vai trò gì?\n6. Share link khác chia sẻ trực tiếp theo user thế nào?\n7. Khi thu hồi share, user đang có link còn truy cập được không?\n8. Tìm kiếm phải lọc quyền tài liệu như thế nào?\n9. Foreign key và index quan trọng nào trong schema?\n\n### Người 4 — Admin và Payment\n\n1. Dashboard tổng hợp chỉ số từ những nhóm dữ liệu nào?\n2. API admin được bảo vệ ở đâu?\n3. Quy trình approve/reject document public là gì?\n4. API key AI lưu và hiển thị ra sao để không lộ plaintext?\n5. Luồng tạo PayOS payment link và callback/webhook là gì?\n6. Vì sao không thể tin query parameter ở trang Payment Result?\n7. Làm sao chống PayOS webhook gửi lặp dẫn đến cộng gói hai lần?\n8. Payment khác Subscription thế nào?\n9. Nếu payment thành công nhưng webhook đến muộn thì UI xử lý thế nào?\n\n### Người 5 — Student Library và Document\n\n1. Quan hệ Semester → Subject → UserSubject → Document là gì?\n2. Upload document kiểm tra những gì trước khi lưu?\n3. Nếu upload R2 thành công nhưng lưu database thất bại thì xử lý thế nào?\n4. Preview khác Download ở HTTP header và trải nghiệm người dùng ra sao?\n5. Private, Pending và Public document khác nhau thế nào?\n6. Ai có quyền sửa title, visibility, comment hoặc download file?\n7. Notification unread được lưu/đánh dấu đã đọc như thế nào?\n8. Vì sao cần kiểm tra MIME type chứ không chỉ extension của file?\n\n### Câu hỏi tình huống dễ bị hỏi thêm\n\n1. Nếu bỏ frontend và gọi API bằng Postman thì có vượt quyền được không?\n2. Nếu hai request đồng thời update cùng dữ liệu thì rủi ro gì?\n3. Nếu R2, PayOS hoặc AI provider lỗi giữa chừng thì dữ liệu có nhất quán không?\n4. Test case quan trọng nhất của feature này là gì?\n5. Code nào chịu trách nhiệm transaction/rollback?\n6. Điểm nào đang là giới hạn của phiên bản hiện tại và hướng cải thiện cụ thể là gì?\n';
fs.writeFileSync(outputPath,out,'utf8');
console.log(JSON.stringify({endpoints:endpoints.length,types:types.length,frontendModules:ui.length}));
