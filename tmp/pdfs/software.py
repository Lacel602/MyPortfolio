from reportlab.pdfgen.canvas import Canvas
from reportlab.pdfbase import pdfmetrics as m
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.pagesizes import A4
from pypdf import PdfReader
from pathlib import Path
import json
for k,n in [('R','times'),('B','timesbd')]:m.registerFont(TTFont(k,'C:/Windows/Fonts/'+n+'.ttf'))
W,H=A4
L=30;R=W-L
path='output/pdf/LeTuanDung_SoftwareEngineer_VI.pdf'
c=Canvas(path,pagesize=A4)
c.setAuthor('Lê Tuấn Dũng');c.setTitle('Lê Tuấn Dũng - Kỹ sư phần mềm')
def w(s,f='R',z=11.6):return m.stringWidth(s,f,z)
def put(x,s,f='R',z=11.6,url=None):
 a=w(s,f,z)
 assert x+a<=R+.01,s
 c.setFont(f,z);c.drawString(x,H-y,s)
 if url:c.linkURL(url,(x,H-y-2,x+a,H-y+z),relative=0)
def center(s,z,f='R'):put((W-w(s,f,z))/2,s,f,z)
def line(offset,g=.8):
 c.setStrokeGray(g);c.setLineWidth(.45 if g else .9);c.line(L,H-y-offset,R,H-y-offset)
def section(s):
 global y
 y+=16;put(L,s,'B',13);line(6,0);y+=24
def para(s,bullet=False,x=L):
 global y
 if bullet:put(x+3,'•');x+=15
 a=''
 for b in s.split():
  if w((a+' '+b).strip())>R-x:
   put(x,a);y+=15;a=''
  a=(a+' '+b).strip()
 put(x,a);y+=17
def entry(name,dates,*items):
 global y
 put(L,name,'B',11.9);put(R-w(dates),dates);y+=17
 for i in items:para(i,True)
def sep():
 global y
 line(-7);y+=12
def skill(s,b):
 put(L,s,'B');para(b,x=L+124)
def project(slug,name,company,*items):
 global y
 j=json.loads(Path('content/projects/'+slug+'.json').read_text(encoding='utf8'))
 s=j['platform']+'  ·  '+company
 put(L,name,'B',11.9);put(R-w(s),s)
 c.linkURL(j['store']['url'],(L,H-y-2,L+w(name,'B',11.9),H-y+12),relative=0)
 y+=17
 for i in items:para(i,True)
y=37;center('Lê Tuấn Dũng',21,'B');y=60;center('Kỹ sư phần mềm',15)
y=82
a='0388 599 602';b='dunglt2002work@gmail.com';d='Trường Sơn, Sầm Sơn, Thanh Hoá';dot='    ·    '
x=(W-w(a+dot+b+dot+d))/2
for s,url in [(a,'tel:+84388599602'),(dot,None),(b,'mailto:'+b),(dot+d,None)]:
 put(x,s,url=url);x+=w(s)
y+=13
section('MỤC TIÊU NGHỀ NGHIỆP')
para('Ứng tuyển vị trí Kỹ sư phần mềm C#/.NET, tập trung vào phát triển API và công cụ tự động hóa. Vận dụng kinh nghiệm thiết kế mô-đun dùng chung, tích hợp dịch vụ và xử lý lỗi trên ứng dụng đã phát hành.')
section('KỸ NĂNG CHUYÊN MÔN')
skill('Lập trình','C#, lập trình hướng đối tượng, cấu trúc dữ liệu và giải thuật, Git')
skill('Thiết kế phần mềm','Thiết kế theo interface, máy trạng thái, xử lý sự kiện, quản lý bộ nhớ đệm')
skill('Tích hợp dịch vụ','REST API, JSON, Gemini API, Firebase Remote Config, Analytics, AppsFlyer')
skill('Phân tích hiệu năng','Unity Profiler, Firebase Crashlytics, phân tích tải CPU và mức sử dụng bộ nhớ')
section('KINH NGHIỆM LÀM VIỆC')
entry('SevenMobi  ·  Lập trình viên Unity','04/2026 - 12/2026',
'Thiết kế các mô-đun C# dùng chung cho nhiều ứng dụng di động. Tách phần tiếp nhận dữ liệu đầu vào khỏi logic xử lý để có thể bổ sung hành vi mới mà vẫn dùng lại mã hiện có.',
'Tự động hóa việc tạo gói âm thanh bằng công cụ đọc cấu trúc thư mục và liên kết các bản ghi.')
sep()
entry('Sonat Game Studio  ·  Lập trình viên Unity','02/2025 - 04/2026',
'Phụ trách nhóm phát triển Slide Jam và đảm nhiệm vai trò lập trình viên chính của hai sản phẩm khác. Tích hợp thanh toán trong ứng dụng, theo dõi sự kiện và cấu hình từ xa.',
'Phân tích báo cáo lỗi bằng Firebase Crashlytics, điều tra nguyên nhân ứng dụng bị đóng đột ngột hoặc không phản hồi trên Android.')
sep()
entry('KIS Vietnam Creative  ·  Lập trình viên Unity','02/2024 - 12/2024',
'Phát triển các tính năng xử lý tương tác vật lý bằng C# và bảo trì ứng dụng di động đã phát hành.')
sep()
entry('FSOFT · FHN.FLT  ·  Thực tập sinh lập trình C#','12/2022 - 06/2023',
'Hỗ trợ chuyển mã IBM RPG sang C# và di chuyển dữ liệu. Tham gia phát triển, bảo trì API backend.')
section('DỰ ÁN TIÊU BIỂU')
project('hide-and-seek','Lacel.Bots  ·  Thư viện C# xử lý hành vi của bot','SevenMobi',
'Thiết kế interface IBotSensor để bổ sung nguồn tín hiệu mới mà không phải sửa logic ra quyết định. Các mô-đun hành vi đọc trạng thái dùng chung và chấm điểm từng hành động.',
'Tách thuật toán so sánh màu khỏi bước lấy mẫu 3D để tái hiện lỗi với cùng một bộ dữ liệu.')
sep()
project('flow-out','Flow Out  ·  Thanh toán và phân tích hành vi người dùng','Sonat Game Studio',
'Xây dựng quy trình mua hàng từ khởi tạo giao dịch, xác thực kết quả đến cấp vật phẩm cho người dùng. Tích hợp hệ thống phân tích nội bộ, Firebase Analytics và AppsFlyer để ghi nhận thao tác trên ứng dụng.')
section('HỌC VẤN VÀ NGOẠI NGỮ')
entry('Đại học FPT  ·  Kỹ thuật phần mềm, chuyên ngành .NET','12/2020 - 11/2024')
para('Tiếng Anh giao tiếp và đọc tài liệu kỹ thuật, tự đánh giá tương đương IELTS 6.5.')
print(y)
c.save()
r=PdfReader(path)
assert len(r.pages)==1 and 'Kỹ sư phần mềm' in r.pages[0].extract_text() and len(r.pages[0]['/Annots'])==4


