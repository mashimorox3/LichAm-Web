/**
 * Full Vietnamese Traditional Almanac (Lịch Vạn Niên) engine.
 * Exact 1:1 port of vn.pham.licham.Almanac.
 */
import * as Lunar from './lunar.js';

const { CAN, CHI, floorMod } = Lunar;

const ANIMALS = ['Chuột', 'Trâu', 'Hổ', 'Mèo', 'Rồng', 'Rắn', 'Ngựa', 'Dê', 'Khỉ', 'Gà', 'Chó', 'Lợn'];
const HOUR_RANGES = [
  '23:00–01:00', '01:00–03:00', '03:00–05:00', '05:00–07:00',
  '07:00–09:00', '09:00–11:00', '11:00–13:00', '13:00–15:00',
  '15:00–17:00', '17:00–19:00', '19:00–21:00', '21:00–23:00'
];

const NAP_AM = [
  ['Hải Trung Kim', 'Kim', 'Vàng trong biển'],
  ['Lư Trung Hỏa', 'Hỏa', 'Lửa trong lò'],
  ['Đại Lâm Mộc', 'Mộc', 'Gỗ rừng lớn'],
  ['Lộ Bàng Thổ', 'Thổ', 'Đất ven đường'],
  ['Kiếm Phong Kim', 'Kim', 'Vàng mũi kiếm'],
  ['Sơn Đầu Hỏa', 'Hỏa', 'Lửa trên núi'],
  ['Giản Hạ Thủy', 'Thủy', 'Nước khe suối'],
  ['Thành Đầu Thổ', 'Thổ', 'Đất đầu thành'],
  ['Bạch Lạp Kim', 'Kim', 'Vàng sáp ong'],
  ['Dương Liễu Mộc', 'Mộc', 'Gỗ cây dương liễu'],
  ['Tuyền Trung Thủy', 'Thủy', 'Nước trong suối'],
  ['Ốc Thượng Thổ', 'Thổ', 'Đất nóc nhà'],
  ['Tích Lịch Hỏa', 'Hỏa', 'Lửa sấm sét'],
  ['Tùng Bách Mộc', 'Mộc', 'Gỗ cây tùng bách'],
  ['Trường Lưu Thủy', 'Thủy', 'Nước sông dài'],
  ['Sa Trung Kim', 'Kim', 'Vàng trong cát'],
  ['Sơn Hạ Hỏa', 'Hỏa', 'Lửa dưới núi'],
  ['Bình Địa Mộc', 'Mộc', 'Gỗ đồng bằng'],
  ['Bích Thượng Thổ', 'Thổ', 'Đất tò vò trên vách'],
  ['Kim Bạch Kim', 'Kim', 'Vàng pha bạc'],
  ['Phú Đăng Hỏa', 'Hỏa', 'Lửa đèn to'],
  ['Thiên Hà Thủy', 'Thủy', 'Nước trên trời'],
  ['Đại Trạch Thổ', 'Thổ', 'Đất nền nhà lớn'],
  ['Thoa Xuyến Kim', 'Kim', 'Vàng trang sức'],
  ['Tang Đố Mộc', 'Mộc', 'Gỗ cây dâu'],
  ['Đại Khê Thủy', 'Thủy', 'Nước khe lớn'],
  ['Sa Trung Thổ', 'Thổ', 'Đất pha cát'],
  ['Thiên Thượng Hỏa', 'Hỏa', 'Lửa trên trời'],
  ['Thạch Lựu Mộc', 'Mộc', 'Gỗ cây thạch lựu'],
  ['Đại Hải Thủy', 'Thủy', 'Nước biển lớn']
];

const TIET_KHI = [
  ['Xuân Phân', 'Giữa mùa xuân, ngày và đêm dài bằng nhau'],
  ['Thanh Minh', 'Trời trong sáng, dịp tảo mộ tri ân tổ tiên'],
  ['Cốc Vũ', 'Mưa rào mùa xuân, trăm loại ngũ cốc đâm chồi'],
  ['Lập Hạ', 'Bắt đầu mùa hạ, vạn vật sinh trưởng mạnh mẽ'],
  ['Tiểu Mãn', 'Lúa chiêm bắt đầu chắc hạt, mưa đầu hạ'],
  ['Mang Chủng', 'Mùa lúa trổ bông, nông vụ vào chính vụ'],
  ['Hạ Chí', 'Ngày dài nhất trong năm, dương khí cực thịnh'],
  ['Tiểu Thử', 'Bắt đầu nắng nóng nhẹ giữa mùa hè'],
  ['Đại Thử', 'Thời điểm nắng nóng cao độ nhất trong năm'],
  ['Lập Thu', 'Bắt đầu mùa thu, gió heo may dần về'],
  ['Xử Thử', 'Nắng nóng mùa hè dần lắng dịu'],
  ['Bạch Lộ', 'Sương sớm trắng xóa trên lá cỏ lúc bình minh'],
  ['Thu Phân', 'Giữa mùa thu, ngày đêm cân bằng, tiết trời mát mẻ'],
  ['Hàn Lộ', 'Sương thu se lạnh, trời cao trong xanh'],
  ['Sương Giáng', 'Sương muối bắt đầu xuất hiện, cuối thu'],
  ['Lập Đông', 'Bắt đầu mùa đông, khí trời chuyển lạnh'],
  ['Tiểu Tuyết', 'Trời rét đậm hơn, phương Bắc có tuyết nhẹ'],
  ['Đại Tuyết', 'Khí lạnh tăng cường giữa mùa đông'],
  ['Đông Chí', 'Ngày ngắn nhất năm, dương khí bắt đầu nảy sinh'],
  ['Tiểu Hàn', 'Rét nhẹ đầu chính đông, chuẩn bị đón Tết'],
  ['Đại Hàn', 'Đợt rét sâu nhất trong năm trước thềm xuân mới'],
  ['Lập Xuân', 'Khởi đầu mùa xuân, vạn vật hồi sinh'],
  ['Vũ Thủy', 'Mưa xuân lất phất, độ ẩm tăng, cây cối nảy lộc'],
  ['Kinh Trập', 'Sấm xuân vang rền đánh thức muôn loài']
];

const SPIRIT_NAMES = [
  'Thanh Long', 'Minh Đường', 'Thiên Hình', 'Chu Tước',
  'Kim Quỹ', 'Bảo Quang', 'Bạch Hổ', 'Ngọc Đường',
  'Thiên Lao', 'Nguyên Vũ', 'Tư Mệnh', 'Câu Trần'
];
const SPIRIT_GOOD = [true, true, false, false, true, true, false, true, false, false, true, false];
const SPIRIT_DESC = [
  'Hoàng Đạo (Rồng Xanh) — đại cát, trăm việc hanh thông, đặc biệt tốt cho xuất hành, cưới hỏi, khai trương.',
  'Hoàng Đạo (Nhà Sáng) — cát lành, thuận lợi gặp quý nhân, cầu tài, thăng chức và ký kết.',
  'Hắc Đạo — nên giữ sự điềm tĩnh, tránh tranh chấp kiện tụng hay khởi công lớn.',
  'Hắc Đạo — đề phòng thị phi lời nói, nên chọn việc nhẹ nhàng và cẩn trọng giao tiếp.',
  'Hoàng Đạo (Kho Vàng) — rất tốt cho cưới hỏi, nhập trạch, cầu tài và tích lũy gia sản.',
  'Hoàng Đạo (Ánh Sáng Quý) — cát tường, thuận cho tế tự, cầu phúc, giao dịch và động thổ.',
  'Hắc Đạo — nên thận trọng khi đi xa hoặc tiến hành việc đại sự; hợp việc cúng lễ giải hạn.',
  'Hoàng Đạo (Điện Ngọc) — đại cát cho học hành, thi cử, khai trương, xuất hành và gia sự.',
  'Hắc Đạo — dễ gặp trở ngại nếu vội vàng; hợp dọn dẹp, tu sửa nhỏ và tĩnh tâm.',
  'Hắc Đạo — cẩn thận thất thoát tài sản, giấy tờ; tránh đầu tư mạo hiểm.',
  'Hoàng Đạo (Sao Bản Mệnh) — tốt cho khởi công, sửa sang nhà cửa, cầu an và thăm hỏi.',
  'Hắc Đạo — không hợp khởi sự lớn; nên hoàn thiện việc đang dang dở.'
];

const TRUC_DATA = [
  ['Trực Kiến', 'Trung bình (Tốt khởi đầu nhỏ)', 'Xuất hành, nhậm chức, gặp gỡ đối tác, trồng cây, nạp tài.', 'Động thổ đào móng, chôn cất, mở kho xuất hàng lớn.'],
  ['Trực Trừ', 'Tốt (Trừ cũ đón mới)', 'Tế tự, cầu phúc, chữa bệnh, dọn dẹp nhà cửa, giải trừ điều xấu, cắt tóc.', 'Cưới hỏi rước dâu, ký kết hợp đồng dài hạn, xuất hành xa.'],
  ['Trực Mãn', 'Tốt (Đầy đủ viên mãn)', 'Cầu phúc, tế tự, cưới hỏi, khai trương, nhập kho, ký kết, may mặc.', 'Chôn cất, kiện tụng, chữa bệnh nặng.'],
  ['Trực Bình', 'Trung bình (Bình hòa ổn định)', 'Sửa chữa đường xá, san nền, giao dịch thường ngày, gặp gỡ bạn bè.', 'Động thổ lớn, mở cửa hàng mới, khởi kiện.'],
  ['Trực Định', 'Tốt (Vững bền lâu dài)', 'Cưới hỏi, đính hôn, ký kết giao kèo, nhập học, mua bán bất động sản, nhậm chức.', 'Kiện tụng tranh chấp, xuất hành đi xa đột xuất.'],
  ['Trực Chấp', 'Trung bình (Giữ gìn bền chặt)', 'Xây dựng nhỏ, tu sửa nhà cửa, tuyển dụng, gieo trồng, ký thỏa thuận.', 'Di chuyển nhà ở, xuất kho, xuất hành đường dài.'],
  ['Trực Phá', 'Xấu (Phá cũ)', 'Phá dỡ nhà cũ, chữa bệnh, cắt bỏ điều không cần thiết.', 'Cưới hỏi, khai trương, động thổ, ký kết, xuất hành quan trọng.'],
  ['Trực Nguy', 'Xấu (Cẩn trọng)', 'Tế tự, cầu an, an sàng, sửa chữa nhỏ trong nhà.', 'Leo cao, đi sông biển, khởi công xây dựng, cưới hỏi.'],
  ['Trực Thành', 'Đại cát (Thành tựu)', 'Khai trương, cưới hỏi, động thổ, nhập trạch, xuất hành, ký kết, nhập học.', 'Kiện tụng, tranh chấp.'],
  ['Trực Thu', 'Tốt (Thu hoạch tích tụ)', 'Thu nợ, nhập kho, cưới hỏi, ký kết, gieo trồng, cầu tài.', 'Chôn cất, mở cửa hàng mới, chữa bệnh bằng phẫu thuật.'],
  ['Trực Khai', 'Đại cát (Khai mở hanh thông)', 'Khai trương, động thổ, cưới hỏi, xuất hành, nhập trạch, nhậm chức, cầu tài.', 'An táng, phá thổ mộ phần.'],
  ['Trực Bế', 'Xấu (Khép lại)', 'Đắp đê, xây tường bao, lấp hố, tế tự, nghỉ ngơi dưỡng sức.', 'Khai trương, cưới hỏi, xuất hành, chữa mắt, nhận chức.']
];

const SAO_28 = [
  ['Giác', 'Giác Mộc Giao', 'Mộc', 'Tốt', 'Cưới hỏi, thi cử, nhậm chức, xuất hành, xây dựng, may mặc.', 'An táng, sửa sang mộ phần.'],
  ['Cang', 'Cang Kim Long', 'Kim', 'Xấu', 'Cắt may, dọn dẹp, hoàn thiện công việc cũ.', 'Cưới hỏi, động thổ, nhậm chức, chôn cất.'],
  ['Đê', 'Đê Thổ Lạc', 'Thổ', 'Xấu', 'Cầu an, tu dưỡng, thu xếp việc gia đình.', 'Khởi công xây dựng, cưới hỏi, xuất hành đường thủy.'],
  ['Phòng', 'Phòng Nhật Thố', 'Nhật', 'Đại cát', 'Cưới hỏi, động thổ, nhập trạch, khai trương, xuất hành, tế tự, gặp quý nhân.', 'Tránh vội vàng trong kiện tụng.'],
  ['Tâm', 'Tâm Nguyệt Hồ', 'Nguyệt', 'Xấu', 'Tế tự, làm việc thiện, dọn dẹp.', 'Khởi công, cưới hỏi, tranh chấp kiện tụng.'],
  ['Vĩ', 'Vĩ Hỏa Hổ', 'Hỏa', 'Tốt', 'Khởi công xây dựng, cưới hỏi, khai trương, xuất hành, đào giếng, nhập học.', 'May mặc quần áo mới cho trẻ nhỏ.'],
  ['Cơ', 'Cơ Thủy Báo', 'Thủy', 'Tốt', 'Khai trương, xuất hành, sửa chữa nhà cửa, đào ao, thu nợ, khởi công.', 'Chôn cất, đóng giường mới.'],
  ['Đẩu', 'Đẩu Mộc Giải', 'Mộc', 'Tốt', 'Khởi tạo, xây dựng, cưới hỏi, khai trương, cắt may, kinh doanh.', 'Đi thuyền xa trong thời tiết xấu.'],
  ['Ngưu', 'Ngưu Kim Ngưu', 'Kim', 'Xấu', 'Đi thăm hỏi, dọn dẹp, chăm sóc gia súc cây trồng.', 'Cưới hỏi, khởi công xây nhà, xuất hành lớn.'],
  ['Nữ', 'Nữ Thổ Bức', 'Thổ', 'Xấu', 'Học tập, đọc sách, công việc nội trợ thường ngày.', 'Khởi công, cưới hỏi, tranh chấp, chôn cất.'],
  ['Hư', 'Hư Nhật Thử', 'Nhật', 'Xấu', 'Tĩnh tâm, cúng lễ cầu an, kiểm kê sổ sách.', 'Khởi công xây dựng, khai trương, cưới hỏi.'],
  ['Nguy', 'Nguy Nguyệt Yến', 'Nguyệt', 'Xấu', 'An táng, tu sửa nhỏ, lễ bái.', 'Xây dựng nhà cao tầng, xuất hành đường thủy, cưới hỏi.'],
  ['Thất', 'Thất Hỏa Trư', 'Hỏa', 'Đại cát', 'Khởi công xây dựng, cưới hỏi, nhập trạch, khai trương, xuất hành, thủy lợi.', 'Không có kiêng kỵ lớn.'],
  ['Bích', 'Bích Thủy Du', 'Thủy', 'Đại cát', 'Cưới hỏi, khởi công, khai trương, nhập trạch, an táng, giao dịch tài chính.', 'Tránh đi đường phía Nam lúc đêm muộn.'],
  ['Khuê', 'Khuê Mộc Lang', 'Mộc', 'Trung bình', 'Học hành, thi cử, viết lách, nghiên cứu, cúng tế.', 'Khai trương lớn, động thổ đào sâu, xuất hành xa.'],
  ['Lâu', 'Lâu Kim Cẩu', 'Kim', 'Tốt', 'Khởi công, cưới hỏi, xây dựng, cắt may, tu sửa vườn tược.', 'Đóng giường, đi thuyền xa.'],
  ['Vị', 'Vị Thổ Trĩ', 'Thổ', 'Tốt', 'Khởi công xây dựng, cưới hỏi, khai trương, lập kho, tế tự.', 'Sửa sang mộ phần cũ.'],
  ['Mão', 'Mão Nhật Kê', 'Nhật', 'Xấu', 'Thu xếp việc tồn đọng, nghỉ ngơi.', 'Khởi công, cưới hỏi, xuất hành, chôn cất.'],
  ['Tất', 'Tất Nguyệt Ô', 'Nguyệt', 'Đại cát', 'Khởi công, cưới hỏi, khai trương, nhập trạch, an táng, trồng trọt.', 'Đi thuyền vượt biển lớn.'],
  ['Chủy', 'Chủy Hỏa Hầu', 'Hỏa', 'Xấu', 'Cầu an, làm việc thiện, giữ gìn sức khỏe.', 'Khởi công, cưới hỏi, nhập trạch, chôn cất.'],
  ['Sâm', 'Sâm Thủy Viên', 'Thủy', 'Tốt', 'Khởi công xây dựng, nhậm chức, xuất hành, thủy lợi, kinh doanh.', 'Cưới hỏi, an táng.'],
  ['Tỉnh', 'Tỉnh Mộc Hãn', 'Mộc', 'Tốt', 'Tế tự, cầu phúc, khởi công, thi cử, nhậm chức, trồng cây.', 'An táng, sửa mộ.'],
  ['Quỷ', 'Quỷ Kim Dương', 'Kim', 'Xấu', 'An táng, tế lễ tổ tiên, dọn dẹp.', 'Cưới hỏi, khai trương, nhập trạch, xuất hành.'],
  ['Liễu', 'Liễu Thổ Chương', 'Thổ', 'Xấu', 'Công việc nhẹ nhàng thường nhật, nghỉ ngơi.', 'Khởi công, cưới hỏi, khai trương, chôn cất.'],
  ['Tinh', 'Tinh Nhật Mã', 'Nhật', 'Xấu', 'Xây dựng nhỏ, trồng cây, dọn dẹp.', 'Cưới hỏi, an táng, kiện tụng.'],
  ['Trương', 'Trương Nguyệt Lộc', 'Nguyệt', 'Đại cát', 'Khởi công, cưới hỏi, khai trương, tế tự, nhập trạch, cầu tài, giao dịch.', 'Không có kiêng kỵ lớn.'],
  ['Dực', 'Dực Hỏa Xà', 'Hỏa', 'Xấu', 'Học tập, nghệ thuật, dọn dẹp, chăm sóc cây cối.', 'Cưới hỏi, động thổ, xuất hành xa, chôn cất.'],
  ['Chẩn', 'Chẩn Thủy Dẫn', 'Thủy', 'Đại cát', 'Khởi công, cưới hỏi, xuất hành, nhập học, mua bán, an táng, khai trương.', 'Tránh nóng nảy trong tranh luận.']
];

const GIO_HOANG_DAO = [
  [0, 1, 3, 6, 8, 9],
  [2, 3, 5, 8, 10, 11],
  [0, 1, 4, 5, 7, 10],
  [0, 2, 3, 6, 7, 9],
  [2, 4, 5, 8, 9, 11],
  [1, 4, 6, 7, 10, 11]
];

const HY_THAN = ['Đông Bắc', 'Tây Bắc', 'Tây Nam', 'Chính Nam', 'Đông Nam', 'Đông Bắc', 'Tây Bắc', 'Tây Nam', 'Chính Nam', 'Đông Nam'];
const TAI_THAN = ['Đông Nam', 'Đông Nam', 'Chính Đông', 'Chính Đông', 'Chính Bắc', 'Chính Nam', 'Tây Nam', 'Tây Nam', 'Chính Tây', 'Tây Bắc'];

const XUAT_HANH_KM = [
  ['Thiên Đạo', 'Xấu (nên cẩn trọng)', 'Xuất hành cầu tài nên tránh đi vội, giữ tâm bình an và chuẩn bị kỹ lưỡng.'],
  ['Thiên Môn', 'Tốt', 'Xuất hành làm mọi việc đều thuận lợi, dễ đạt được điều mong muốn.'],
  ['Thiên Đường', 'Đại cát', 'Xuất hành tốt đẹp, gặp quý nhân phù trợ, buôn bán hanh thông, mọi việc như ý.'],
  ['Thiên Tài', 'Tốt', 'Nên xuất hành, cầu tài đắc lợi, được người tốt giúp đỡ tận tình.'],
  ['Thiên Tặc', 'Xấu', 'Xuất hành bất lợi, cầu tài khó thành, cần giữ gìn đồ đạc cẩn thận trên đường.'],
  ['Thiên Dương', 'Tốt', 'Xuất hành hanh thông, cầu tài được tài, hỏi vợ được vợ, trăm việc suôn sẻ.'],
  ['Hảo Thương', 'Tốt', 'Xuất hành thuận lợi, gặp người lớn nâng đỡ, làm việc chính nghĩa đều thành.'],
  ['Đạo Tặc', 'Xấu', 'Rất nên thận trọng khi đi xa, tránh mang nhiều tiền bạc quý giá bên mình.'],
  ['Thuần Dương', 'Đại cát', 'Xuất hành tốt, lúc về cũng tốt, nhiều thuận lợi, được quý nhân trợ giúp.'],
  ['Đường Phong', 'Đại cát', 'Xuất hành rất tốt, quý nhân phù trợ, tài lộc hanh thông, gặp nhiều may mắn.'],
  ['Kim Thổ', 'Xấu', 'Đi xa dễ gặp trắc trở nhỏ; nếu cần đi nên chọn giờ Hoàng Đạo cho bình an.'],
  ['Kim Đường', 'Tốt', 'Xuất hành thuận buồm xuôi gió, có tài lộc, gặp người tốt giúp sức.']
];

const QUOTES = [
  'Uống nước nhớ nguồn, ăn quả nhớ kẻ trồng cây.',
  'Cây có cội, nước có nguồn; con người có tổ, có tông.',
  'Công cha như núi Thái Sơn, nghĩa mẹ như nước trong nguồn chảy ra.',
  'Một giọt máu đào hơn ao nước lã.',
  'Anh em như thể tay chân, rách lành đùm bọc dở hay đỡ đần.',
  'Có công mài sắt, có ngày nên kim.',
  'Tích tiểu thành đại, góp gió thành bão.',
  'Ở hiền gặp lành, tích đức để phúc cho muôn đời sau.',
  'Lời nói chẳng mất tiền mua, lựa lời mà nói cho vừa lòng nhau.',
  'Đi một ngày đàng, học một sàng khôn.',
  'Thất bại là mẹ thành công; bền chí ắt nên đại sự.',
  'Một cây làm chẳng nên non, ba cây chụm lại nên hòn núi cao.',
  'Đói cho sạch, rách cho thơm; giữ tròn gia phong nề nếp.',
  'Gia hòa vạn sự hưng — nhà thuận hòa thì muôn việc hưng thịnh.',
  'Kính lão đắc thọ, hiếu thảo với ông bà cha mẹ là gốc của phúc đức.',
  'Tâm an vạn sự an, lòng sáng đường đi khắc rộng mở.',
  'Chữ tâm kia mới bằng ba chữ tài. — Nguyễn Du',
  'Gần mực thì đen, gần đèn thì rạng.',
  'Học ăn, học nói, học gói, học mở.',
  'Sông có khúc, người có lúc; biết nhẫn nại sẽ qua cơn sóng gió.',
  'Lá lành đùm lá rách, thương người như thể thương thân.',
  'Thắng không kiêu, bại không nản.',
  'Cần cù bù thông minh, kiên trì tạo nên kỳ tích.',
  'Mỗi ngày chọn một niềm vui, chọn tới chọn lui cũng vừa đến tối. — Trịnh Công Sơn',
  'Phúc đức tại mẫu, gia đạo hưng long nhờ lòng nhân hậu.',
  'Đường đi khó không khó vì ngăn sông cách núi, mà khó vì lòng người ngại núi e sông.',
  'Chim có tổ, người có tông; giữ gìn gia phả là giữ cội nguồn.',
  'Chậm mà chắc, tĩnh tại sẽ thấy đường sáng.',
  'Biết đủ là giàu, biết dừng là khôn, biết ơn là hạnh phúc.',
  'Ngày mới mang theo cơ hội mới — khởi sự bằng lòng chân thành.'
];

function computeCanChiRelation(can, chi) {
  const canElem = [0, 0, 1, 1, 2, 2, 3, 3, 4, 4];
  const chiElem = [4, 2, 0, 0, 2, 1, 1, 2, 3, 3, 2, 4];
  const elemNames = ['Mộc', 'Hỏa', 'Thổ', 'Kim', 'Thủy'];
  const c = canElem[can];
  const h = chiElem[chi];
  if (c === h) return `Ngày Đồng Hành (${elemNames[c]} – ${elemNames[h]}), cát hòa`;
  if ((c + 1) % 5 === h) return `Ngày Bảo Nhật (Can ${elemNames[c]} sinh Chi ${elemNames[h]}), đại cát`;
  if ((h + 1) % 5 === c) return `Ngày Nghĩa Nhật (Chi ${elemNames[h]} sinh Can ${elemNames[c]}), cát lợi`;
  if ((c + 2) % 5 === h) return `Ngày Chế Nhật (Can ${elemNames[c]} khắc Chi ${elemNames[h]}), trung bình`;
  return `Ngày Phạt Nhật (Chi ${elemNames[h]} khắc Can ${elemNames[c]}), nên thận trọng`;
}

function computeHacThan(sexaIdx) {
  if (sexaIdx <= 15) return 'Tại Thiên (lên trời — không phạm hướng đất)';
  if (sexaIdx <= 20) return 'Đông Bắc';
  if (sexaIdx <= 26) return 'Chính Đông';
  if (sexaIdx <= 31) return 'Đông Nam';
  if (sexaIdx <= 37) return 'Chính Nam';
  if (sexaIdx <= 42) return 'Tây Nam';
  if (sexaIdx <= 48) return 'Chính Tây';
  if (sexaIdx <= 53) return 'Tây Bắc';
  return 'Chính Bắc';
}

function computeKhongMinhIndex(lunarMonth, lunarDay) {
  const group = (lunarMonth - 1) % 3;
  if (group === 0) return floorMod(lunarDay - 1, 6);
  if (group === 1) {
    const map = [6, 7, 8, 9, 10, 11, 3, 1];
    return map[floorMod(lunarDay - 1, 8)];
  }
  const map = [2, 5, 4, 6, 8, 9, 11, 0];
  return map[floorMod(lunarDay - 1, 8)];
}

function computeMoonPhaseName(day, monthLength) {
  if (day === 1) return 'Trăng Sóc (Mùng 1)';
  if (day <= 6) return 'Trăng Lưỡi Liềm đầu tháng';
  if (day <= 9) return 'Trăng Thượng Huyền';
  if (day <= 14) return 'Trăng Khuyết đầu tháng';
  if (day === 15 || day === 16) return 'Trăng Tròn (Vọng)';
  if (day <= 21) return 'Trăng Khuyết cuối tháng';
  if (day <= 24) return 'Trăng Hạ Huyền';
  if (day < monthLength) return 'Trăng Lưỡi Liềm cuối tháng';
  return 'Trăng Tối cuối tháng';
}

export function isHoangDaoDay(solar) {
  const l = Lunar.fromSolar(solar);
  const jd = Lunar.jdFromSolar(solar);
  const dayChi = floorMod(jd + 1, 12);
  const startChi = ((l.month - 1) % 6) * 2;
  const spiritIdx = floorMod(dayChi - startChi, 12);
  return SPIRIT_GOOD[spiritIdx];
}

export function of(solar) {
  const lunar = Lunar.fromSolar(solar);
  const jd = Lunar.jdFromSolar(solar);
  const monthLength = Lunar.lunarMonthLength(solar);

  const yearCan = floorMod(lunar.year + 6, 10);
  const yearChi = floorMod(lunar.year + 8, 12);
  const monthCan = floorMod((yearCan % 5) * 2 + 2 + (lunar.month - 1), 10);
  const monthChi = floorMod(lunar.month + 1, 12);
  const dayCan = floorMod(jd + 9, 10);
  const dayChi = floorMod(jd + 1, 12);
  const tyCan = floorMod((dayCan % 5) * 2, 10);

  const canChiYear = `${CAN[yearCan]} ${CHI[yearChi]}`;
  const canChiMonth = `${CAN[monthCan]} ${CHI[monthChi]}${lunar.leap ? ' (nhuận)' : ''}`;
  const canChiDay = `${CAN[dayCan]} ${CHI[dayChi]}`;
  const canChiHourTy = `${CAN[tyCan]} Tý`;
  const yearAnimal = `Năm con ${ANIMALS[yearChi]}`;

  const yearSexa = floorMod(6 * yearCan - 5 * yearChi, 60);
  const yNa = NAP_AM[Math.floor(yearSexa / 2)];
  const yearNapAm = `${yNa[0]} (${yNa[1]})`;

  const daySexa = floorMod(6 * dayCan - 5 * dayChi, 60);
  const na = NAP_AM[Math.floor(daySexa / 2)];
  const dayNapAm = na[0];
  const dayElement = na[1];
  const dayNapAmMeaning = na[2];
  const nguHanhRelation = computeCanChiRelation(dayCan, dayChi);

  const sunLon = Lunar.sunLongitudeDegrees(jd);
  const tkIdx = floorMod(Math.floor(sunLon / 15.0), 24);
  const [tietKhiName, tietKhiDesc] = TIET_KHI[tkIdx];

  const startChi = ((lunar.month - 1) % 6) * 2;
  const spiritIdx = floorMod(dayChi - startChi, 12);
  const spiritName = SPIRIT_NAMES[spiritIdx];
  const isHoangDao = SPIRIT_GOOD[spiritIdx];
  const spiritDesc = SPIRIT_DESC[spiritIdx];

  const goodHours = new Set(GIO_HOANG_DAO[dayChi % 6]);
  const gioHoangDao = [];
  const gioHacDao = [];
  for (let h = 0; h < 12; h++) {
    const label = `${CHI[h]} (${HOUR_RANGES[h]})`;
    if (goodHours.has(h)) gioHoangDao.push(label);
    else gioHacDao.push(label);
  }

  const trucIdx = floorMod(dayChi - monthChi, 12);
  const [trucName, trucRating, trucGood, trucBad] = TRUC_DATA[trucIdx];

  const saoIdx = floorMod(jd + 11, 28);
  const [saoName, saoFullName, saoElement, saoRating, saoGood, saoBad] = SAO_28[saoIdx];

  const hyThan = HY_THAN[dayCan];
  const taiThan = TAI_THAN[dayCan];
  const hacThan = computeHacThan(daySexa);

  const oppChi = (dayChi + 6) % 12;
  const oppCan1 = (dayCan + 4) % 10;
  const oppCan2 = (dayCan + 6) % 10;
  const tuoiXung = `${CAN[oppCan1]} ${CHI[oppChi]}, ${CAN[oppCan2]} ${CHI[oppChi]} (hành xung chi ${CHI[oppChi]})`;

  const kmIdx = computeKhongMinhIndex(lunar.month, lunar.day);
  const [xuatHanhName, xuatHanhRating, xuatHanhDesc] = XUAT_HANH_KM[kmIdx];

  let goodActions = isHoangDao ? `Ngày Hoàng Đạo (${spiritName}): ` : '';
  goodActions += trucGood;
  if (saoRating !== 'Xấu') {
    goodActions += ` Sao ${saoName} thuận cho: ${saoGood}`;
  }

  let badActions = trucBad;
  if (saoRating === 'Xấu') {
    badActions += ` Sao ${saoName} kỵ: ${saoBad}`;
  } else if (!saoBad.startsWith('Không có')) {
    badActions += ` Lưu ý thêm: ${saoBad}`;
  }

  return {
    solar,
    lunar,
    jd,
    monthLength,
    canChiYear,
    canChiMonth,
    canChiDay,
    canChiHourTy,
    yearAnimal,
    yearNapAm,
    dayNapAm,
    dayElement,
    dayNapAmMeaning,
    nguHanhRelation,
    tietKhiName,
    tietKhiDesc,
    spiritName,
    isHoangDao,
    spiritDesc,
    gioHoangDao,
    gioHacDao,
    trucName,
    trucRating,
    trucGood,
    trucBad,
    saoName,
    saoFullName,
    saoElement,
    saoRating,
    saoGood,
    saoBad,
    hyThan,
    taiThan,
    hacThan,
    tuoiXung,
    xuatHanhName,
    xuatHanhRating,
    xuatHanhDesc,
    goodActions,
    badActions,
    moonPhaseName: computeMoonPhaseName(lunar.day, monthLength),
    quote: QUOTES[floorMod(jd, QUOTES.length)],
    festival: Lunar.festival(solar)
  };
}
