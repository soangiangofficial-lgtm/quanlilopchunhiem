
/**
 * HE THONG QUAN LY LOP HOC - BACKEND (GOOGLE APPS SCRIPT)
 * -------------------------------------------------------
 * Hướng dẫn Deploy:
 * 1. Nhấn nút "Deploy" (Triển khai) -> "New deployment" (Tùy chọn mới).
 * 2. Chọn loại: "Web app".
 * 3. Description: "Version 1".
 * 4. Execute as: "Me" (Tôi).
 * 5. Who has access: "Anyone" (Bất kỳ ai) -> QUAN TRỌNG ĐỂ TRÁNH LỖI CORS.
 * 6. Nhấn "Deploy", copy URL (có đuôi /exec) dán vào trang Cấu hình của Web.
 */

// --- 1. CONFIGURATION & SCHEMA ---

const SCHEMA = {
  Users: ['id', 'username', 'password', 'fullName', 'role', 'linkedStudentId', 'avatarUrl', 'createdAt'],
  Classes: ['id', 'className', 'schoolYear', 'homeroomTeacher', 'note', 'grade'],
  Students: ['id', 'classId', 'fullName', 'dob', 'gender', 'studentCode', 'address', 'parentId', 'status', 'xp', 'level', 'avatarUrl'],
  Parents: ['id', 'fullName', 'phone', 'email', 'relationship', 'studentId'],
  Attendance: ['id', 'classId', 'studentId', 'date', 'status', 'note'],
  Behavior: ['id', 'studentId', 'classId', 'date', 'type', 'content', 'points'],
  Announcements: ['id', 'classId', 'title', 'content', 'target', 'pinned', 'createdAt'],
  Documents: ['id', 'classId', 'title', 'url', 'category', 'createdAt'],
  Tasks: ['id', 'classId', 'title', 'description', 'dueDate', 'requireReply', 'createdAt'],
  TaskReplies: ['id', 'taskId', 'studentId', 'parentId', 'replyText', 'attachmentsJson', 'createdAt'],
  MessageThreads: ['id', 'threadKey', 'participantsJson', 'lastMessageAt'],
  Messages: ['id', 'threadId', 'fromRole', 'content', 'createdAt'],
  Questions: ['id', 'type', 'content', 'optionsJson', 'correctAnswerJson', 'points'],
  Settings: ['key', 'value', 'description', 'updatedAt'],
  Logs: ['id', 'action', 'userId', 'details', 'timestamp']
};

// Dữ liệu mẫu để khởi tạo (Seed Data)
const SAMPLE_DATA = {
  Classes: [
    ['c1', 'CNTT7B', '2024-2026', 'Võ Thị Hoa', 'Lớp chọn', '7'],
    ['c2', 'CNTT8A', '2025-2027', 'Võ Thị Hoa', '', '8'],
    ['c3', 'CNTT7A', '2024-2026', 'Hoàng Hữu Thành', '', '7']
  ],
  Users: [
    ['u1', 'admin', '123', 'Quản Trị Viên', 'ADMIN', '', '', new Date().toISOString()],
    ['u2', 'gv01', '123', 'Võ Thị Hoa', 'TEACHER', '', '', new Date().toISOString()],
    ['u3', 'hs01', '123', 'Hoàng Văn Hưởng', 'STUDENT', 's1', '', new Date().toISOString()],
    ['u4', 'ph01', '123', 'Hoàng Hưởng (PH)', 'PARENT', 's1', '', new Date().toISOString()]
  ],
  Students: [
    ['s1', 'c1', 'Hoàng Văn Hưởng', '2010-05-15', 'Nam', 'HS001', 'Hà Nội', 'p1', 'Đang học', 150, 2, ''],
    ['s2', 'c1', 'Nguyễn Thị Lan', '2010-08-20', 'Nữ', 'HS002', 'Hà Nội', '', 'Đang học', 50, 1, ''],
    ['s3', 'c2', 'Trần Văn Đức', '2009-02-10', 'Nam', 'HS003', 'Đà Nẵng', '', 'Đang học', 0, 1, '']
  ],
  Parents: [
    ['p1', 'Hoàng Hưởng', '0907786451', 'ph1@email.com', 'Bố', 's1'],
    ['p2', 'Phụ Huynh 2', '0907688323', 'ph2@email.com', 'Mẹ', 's2']
  ],
  Attendance: [
    ['att1', 'c1', 's1', new Date().toISOString().split('T')[0], 'Có mặt', ''],
    ['att2', 'c1', 's2', new Date().toISOString().split('T')[0], 'Vắng', 'Có phép']
  ],
  Behavior: [
    ['beh1', 's1', 'c1', new Date().toISOString().split('T')[0], 'Khen ngợi', 'Phát biểu xây dựng bài', 10]
  ],
  Settings: [
    ['school_year_current', '2024-2025', 'Năm học hiện tại', new Date().toISOString()],
    ['allow_parent_msg', 'true', 'Cho phép phụ huynh nhắn tin', new Date().toISOString()]
  ]
};

// --- 2. WEB APP HANDLERS (doGet, doPost) ---

function doGet(e) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return createJSONOutput({ 
    status: "Active", 
    timestamp: new Date().toISOString(),
    dbName: ss.getName(),
    message: "Hệ thống quản lý lớp học đã sẵn sàng."
  });
}

function doPost(e) {
  // Lock service để tránh xung đột khi ghi dữ liệu đồng thời
  const lock = LockService.getScriptLock();
  // Đợi tối đa 10 giây để lấy lock
  if (!lock.tryLock(10000)) {
    return createJSONOutput({ ok: false, error: "Server busy, please try again." });
  }

  try {
    if (!e.postData || !e.postData.contents) {
      throw new Error("No POST data received");
    }

    const request = JSON.parse(e.postData.contents);
    const { action, payload } = request;
    let result = null;

    // Routing
    if (action.startsWith('auth.')) {
      result = handleAuth(action, payload);
    } else {
      // Parse action: "students.list" -> entity="Students", method="list"
      const parts = action.split('.');
      if (parts.length !== 2) throw new Error("Invalid action format");
      
      const tableKey = mapTableKey(parts[0]);
      const method = parts[1];
      
      if (SCHEMA[tableKey]) {
        result = handleCRUD(tableKey, method, payload);
      } else {
        throw new Error(`Unknown table: ${parts[0]}`);
      }
    }

    return createJSONOutput({ ok: true, data: result });

  } catch (err) {
    return createJSONOutput({ ok: false, error: err.toString() });
  } finally {
    lock.releaseLock();
  }
}

// --- 3. CORE LOGIC HANDLERS ---

function handleAuth(action, payload) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName('Users');
  if (!sheet) throw new Error("Users table not found");
  
  const users = readAll(sheet);
  
  if (action === 'auth.login') {
    const { username, password } = payload;
    const user = users.find(u => 
      String(u.username).trim() === String(username).trim() && 
      String(u.password).trim() === String(password).trim()
    );
    return user || null;
  }
  
  if (action === 'auth.register') {
    const { username } = payload;
    if (users.find(u => String(u.username).trim() === String(username).trim())) {
      throw new Error("Tên đăng nhập đã tồn tại");
    }
    
    // Auto generate ID if missing
    const newUser = { 
      ...payload, 
      id: payload.id || Utilities.getUuid(), 
      createdAt: new Date().toISOString() 
    };
    
    appendRow(sheet, newUser);
    return newUser;
  }
}

function handleCRUD(sheetName, method, payload) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(sheetName);
  
  // Tự động tạo bảng nếu chưa có (Fallback safety)
  if (!sheet) {
     setupDatabase(); 
     sheet = ss.getSheetByName(sheetName);
     if (!sheet) throw new Error(`Could not create sheet ${sheetName}`);
  }

  if (method === 'list') {
    return readAll(sheet);
  }
  
  if (method === 'create') {
    const newItem = { ...payload };
    // Đảm bảo ID
    if (!newItem.id) newItem.id = Utilities.getUuid();
    // Đảm bảo timestamp
    if (SCHEMA[sheetName].includes('createdAt') && !newItem.createdAt) {
      newItem.createdAt = new Date().toISOString();
    }
    
    appendRow(sheet, newItem);
    return newItem;
  }
  
  if (method === 'update') {
    const id = payload.id;
    if (!id) throw new Error("Missing ID for update");
    
    const updatedItem = updateRow(sheet, id, payload);
    return updatedItem;
  }
  
  if (method === 'delete') {
    const { id } = payload;
    if (!id) throw new Error("Missing ID for delete");
    
    const success = deleteRow(sheet, id);
    return { id, deleted: success };
  }
  
  throw new Error(`Unknown method: ${method}`);
}

// --- 4. SHEET OPERATIONS (LOW LEVEL) ---

function getHeaders(sheet) {
  const lastCol = sheet.getLastColumn();
  if (lastCol === 0) return [];
  // Đọc dòng 1 làm header
  return sheet.getRange(1, 1, 1, lastCol).getValues()[0];
}

function readAll(sheet) {
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return []; // Chỉ có header hoặc trống
  
  const headers = getHeaders(sheet);
  const dataRange = sheet.getRange(2, 1, lastRow - 1, headers.length);
  const data = dataRange.getValues();
  
  return data.map(row => {
    const item = {};
    headers.forEach((header, index) => {
      if(header) {
         let val = row[index];
         // Chuyển Date object về ISO string để JSON không bị lỗi
         if (val instanceof Date) val = val.toISOString();
         item[header] = val === "" ? null : val; // Convert empty string to null/empty
         if (val !== null) item[header] = val; // Keep existing logic
      }
    });
    return item;
  });
}

function appendRow(sheet, item) {
  const headers = getHeaders(sheet);
  const rowData = headers.map(header => {
    const val = item[header];
    return val === undefined || val === null ? '' : val;
  });
  sheet.appendRow(rowData);
}

function updateRow(sheet, id, item) {
  const headers = getHeaders(sheet);
  const idIndex = headers.indexOf('id');
  if (idIndex === -1) throw new Error("Column 'id' not found");

  const data = sheet.getDataRange().getValues();
  // Start loop from 1 to skip header
  for(let i = 1; i < data.length; i++) {
     if (String(data[i][idIndex]) === String(id)) {
       const rowIndex = i + 1; // 1-based index
       
       // Map new values, keep old ones if not provided in payload? 
       // Usually PUT implies replace, PATCH implies partial. 
       // Here we implement replace logic but respecting schema
       const newRowData = headers.map(header => {
         // Nếu payload có key thì dùng, không thì dùng giá trị cũ (Partial Update style)
         // Hoặc dùng giá trị mới hoàn toàn.
         // Với logic của app React, payload thường gửi full object.
         // Tuy nhiên để an toàn, ta dùng logic:
         if (item.hasOwnProperty(header)) {
            return item[header] === undefined || item[header] === null ? '' : item[header];
         }
         return data[i][headers.indexOf(header)]; // Keep old value
       });
       
       sheet.getRange(rowIndex, 1, 1, headers.length).setValues([newRowData]);
       return item;
     }
  }
  throw new Error("Item not found: " + id);
}

function deleteRow(sheet, id) {
  const headers = getHeaders(sheet);
  const idIndex = headers.indexOf('id');
  if (idIndex === -1) throw new Error("Column 'id' not found");

  const data = sheet.getDataRange().getValues();
  for(let i = 1; i < data.length; i++) {
     if (String(data[i][idIndex]) === String(id)) {
       sheet.deleteRow(i + 1);
       return true;
     }
  }
  return false;
}

// --- 5. UTILITIES ---

function mapTableKey(key) {
  // Map frontend resource names (camelCase) to Sheet names (PascalCase)
  const mapping = {
    'users': 'Users', 'classes': 'Classes', 'students': 'Students',
    'parents': 'Parents', 'attendance': 'Attendance', 'behavior': 'Behavior',
    'announcements': 'Announcements', 'documents': 'Documents', 'tasks': 'Tasks',
    'taskReplies': 'TaskReplies', 'messageThreads': 'MessageThreads', 'messages': 'Messages',
    'questions': 'Questions', 'settings': 'Settings', 'logs': 'Logs'
  };
  return mapping[key] || (key.charAt(0).toUpperCase() + key.slice(1)); 
}

function createJSONOutput(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}

/**
 * HÀM KHỞI TẠO DATABASE (Chạy thủ công 1 lần)
 */
function setupDatabase() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let createdCount = 0;
  let seededCount = 0;

  for (const [sheetName, headers] of Object.entries(SCHEMA)) {
    let sheet = ss.getSheetByName(sheetName);

    if (!sheet) {
      sheet = ss.insertSheet(sheetName);
      createdCount++;
    }

    if (sheet.getLastRow() === 0) {
      // 1. Header
      const headerRange = sheet.getRange(1, 1, 1, headers.length);
      headerRange.setValues([headers]);
      headerRange.setFontWeight("bold");
      headerRange.setBackground("#4285f4");
      headerRange.setFontColor("#ffffff");
      sheet.setFrozenRows(1);

      // 2. Seed Data
      if (SAMPLE_DATA[sheetName] && SAMPLE_DATA[sheetName].length > 0) {
        const data = SAMPLE_DATA[sheetName];
        // Normalize data length to match header
        const validData = data.map(row => {
           while (row.length < headers.length) row.push('');
           return row.slice(0, headers.length);
        });
        sheet.getRange(2, 1, validData.length, headers.length).setValues(validData);
        seededCount++;
      }
    }
  }
  
  // Cleanup
  const sheet1 = ss.getSheetByName('Sheet1');
  if (sheet1 && sheet1.getLastRow() === 0) ss.deleteSheet(sheet1);

  console.log(`Setup Complete: Created ${createdCount}, Seeded ${seededCount}`);
  return "Database Setup Successful";
}
