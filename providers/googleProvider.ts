
import { IDataProvider, SyncStatus } from '../core/dataProvider';
import {
  Attendance,
  AttendanceItem,
  Behavior,
  ClassInfo,
  MessageThread,
  Message,
  Parent,
  Report,
  Student,
  Task,
  TaskReply,
  Announcement,
  Document,
  Question,
  User
} from '../core/types';

// Default Fallback URL
const DEFAULT_GAS_URL = 'https://script.google.com/macros/s/AKfycbwHYuBQafFwqSCEHVu83-MCKVl3kNBo-YUfuYNgdTvDamtpTq6-43cLCu44HfG3yYo-/exec';

const STORAGE_API_KEY = 'homeroom_api_url';
const CURRENT_USER_KEY = 'homeroom_current_user';
const CACHE_KEY = 'homeroom_google_cache_v2';

interface CacheDB {
  users: User[];
  classes: ClassInfo[];
  students: Student[];
  parents: Parent[];
  attendance: Attendance[];
  behaviors: Behavior[];
  announcements: Announcement[];
  documents: Document[];
  tasks: Task[];
  taskReplies: TaskReply[];
  threads: MessageThread[];
  messages: Message[];
  questions: Question[];
  lastSync: string | null;
}

const DEFAULT_CACHE: CacheDB = {
  users: [], classes: [], students: [], parents: [], attendance: [], behaviors: [],
  announcements: [], documents: [], tasks: [], taskReplies: [],
  threads: [], messages: [], questions: [], lastSync: null
};

export class GoogleProvider implements IDataProvider {
  private cache: CacheDB;
  private apiUrl: string;
  private syncStatus: SyncStatus = 'IDLE';
  private listeners: ((status: SyncStatus, lastSync: Date | null) => void)[] = [];

  constructor() {
    this.cache = this.loadCache();
    // Load API URL from local storage or use default
    this.apiUrl = localStorage.getItem(STORAGE_API_KEY) || DEFAULT_GAS_URL;
  }

  // --- Config & Connection ---
  getApiUrl(): string {
    return this.apiUrl;
  }

  setApiUrl(url: string): void {
    this.apiUrl = url;
    localStorage.setItem(STORAGE_API_KEY, url);
  }

  async checkConnection(): Promise<boolean> {
    try {
      // doGet in GAS usually returns a simple status object
      const response = await fetch(this.apiUrl, { method: 'GET' });
      const data = await response.json();
      return data && data.status === 'Active';
    } catch (e) {
      console.error('Connection Check Failed:', e);
      return false;
    }
  }

  private loadCache(): CacheDB {
    const raw = localStorage.getItem(CACHE_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        return { ...DEFAULT_CACHE, ...parsed };
      } catch (e) {
        return DEFAULT_CACHE;
      }
    }
    return DEFAULT_CACHE;
  }

  private saveCache() {
    localStorage.setItem(CACHE_KEY, JSON.stringify(this.cache));
  }

  private setSyncStatus(status: SyncStatus) {
    this.syncStatus = status;
    this.notifyListeners();
  }

  private notifyListeners() {
    const lastSyncDate = this.cache.lastSync ? new Date(this.cache.lastSync) : null;
    this.listeners.forEach(cb => cb(this.syncStatus, lastSyncDate));
  }

  subscribe(callback: (status: SyncStatus, lastSync: Date | null) => void): () => void {
    this.listeners.push(callback);
    // Init state
    const lastSyncDate = this.cache.lastSync ? new Date(this.cache.lastSync) : null;
    callback(this.syncStatus, lastSyncDate);
    return () => {
      this.listeners = this.listeners.filter(cb => cb !== callback);
    };
  }

  getSyncState() {
    return {
      status: this.syncStatus,
      lastSync: this.cache.lastSync ? new Date(this.cache.lastSync) : null
    };
  }

  // Raw API call
  private async call(action: string, payload: any = {}): Promise<any> {
    if (!this.apiUrl) throw new Error("API URL not configured");
    
    try {
      const response = await fetch(this.apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action, payload })
      });
      const result = await response.json();
      if (!result.ok) throw new Error(result.error || 'Unknown API Error');
      return result.data;
    } catch (error) {
      console.error(`GAS API Error [${action}]:`, error);
      throw error;
    }
  }

  async init(): Promise<void> {
    // Only auto-sync if we have no data, otherwise wait for App to trigger or manual sync
    if (!this.cache.lastSync) {
        // Run initial sync silently if needed, or just let the app handle it
    }
    return Promise.resolve();
  }

  async sync(): Promise<void> {
    if (this.syncStatus === 'SYNCING') return;
    this.setSyncStatus('SYNCING');

    try {
      // Parallel fetch of all tables
      const [
        users, classes, students, parents, attendance, behaviors,
        announcements, documents, tasks, taskReplies,
        threads, messages, questions
      ] = await Promise.all([
        this.call('users.list'),
        this.call('classes.list'),
        this.call('students.list'),
        this.call('parents.list'),
        this.call('attendance.list'),
        this.call('behavior.list'),
        this.call('announcements.list'),
        this.call('documents.list'),
        this.call('tasks.list'),
        this.call('taskReplies.list'),
        this.call('messageThreads.list'),
        this.call('messages.list'),
        this.call('questions.list'),
      ]);

      // Normalize dates to YYYY-MM-DD to avoid time component issues
      const normalizeDate = (d: string) => d && d.includes('T') ? d.split('T')[0] : d;

      if (attendance) attendance.forEach((a: any) => a.date = normalizeDate(a.date));
      if (behaviors) behaviors.forEach((b: any) => b.date = normalizeDate(b.date));

      // Ensure XP and Level are numbers
      if (students) {
        students.forEach((s: any) => {
           s.xp = Number(s.xp) || 0;
           s.level = Number(s.level) || 1;
        });
      }

      this.cache = {
        ...this.cache,
        users, classes, students, parents, attendance, behaviors,
        announcements, documents, tasks, taskReplies,
        threads, messages, questions,
        lastSync: new Date().toISOString()
      };
      
      this.saveCache();
      this.setSyncStatus('IDLE');
    } catch (err) {
      this.setSyncStatus('ERROR');
      console.error('Full Sync Failed:', err);
    }
  }

  // --- Auth ---
  // Auth is still direct to server for security
  async login(username: string, password: string): Promise<User | null> {
    // Clean inputs: Trim whitespace to avoid copy-paste errors
    const cleanPayload = {
        username: String(username).trim(),
        password: String(password).trim()
    };
    const user = await this.call('auth.login', cleanPayload);
    if (user) {
      localStorage.setItem(CURRENT_USER_KEY, JSON.stringify(user));
    }
    return user;
  }

  async register(user: Omit<User, 'id'>): Promise<User> {
    // Clean inputs
    const cleanUser = {
        ...user,
        username: String(user.username).trim(),
        password: String(user.password).trim(),
        fullName: String(user.fullName).trim()
    };
    const newUser = await this.call('auth.register', cleanUser);
    if (newUser) {
       localStorage.setItem(CURRENT_USER_KEY, JSON.stringify(newUser));
    }
    return newUser;
  }

  async getCurrentUser(): Promise<User | null> {
    const raw = localStorage.getItem(CURRENT_USER_KEY);
    return raw ? JSON.parse(raw) : null;
  }

  async logout(): Promise<void> {
    localStorage.removeItem(CURRENT_USER_KEY);
  }

  // --- User Management (Admin) ---
  async getUsers(): Promise<User[]> {
     return this.cache.users;
  }

  async addUser(user: User): Promise<void> {
    const newUser = await this.call('auth.register', user);
    this.cache.users.push(newUser);
    this.saveCache();
  }

  async updateUser(user: User): Promise<void> {
    const idx = this.cache.users.findIndex(u => u.id === user.id);
    if (idx !== -1) {
       this.cache.users[idx] = user;
       this.saveCache();
    }
    await this.call('users.update', user);
  }

  async removeUser(id: string): Promise<void> {
    this.cache.users = this.cache.users.filter(u => u.id !== id);
    this.saveCache();
    await this.call('users.delete', { id });
  }

  // --- Helpers for Optimistic UI ---
  // Update local cache immediately, then sync background
  
  // --- Classes ---
  async getClasses(): Promise<ClassInfo[]> { return this.cache.classes; }
  async addClass(info: ClassInfo): Promise<void> {
    this.cache.classes.push(info); this.saveCache();
    this.call('classes.create', info).catch(console.error);
  }
  async updateClass(info: ClassInfo): Promise<void> {
    const idx = this.cache.classes.findIndex(c => c.id === info.id);
    if (idx !== -1) { this.cache.classes[idx] = info; this.saveCache(); }
    this.call('classes.update', info).catch(console.error);
  }
  async removeClass(id: string): Promise<void> {
    this.cache.classes = this.cache.classes.filter(c => c.id !== id); this.saveCache();
    this.call('classes.delete', { id }).catch(console.error);
  }

  // --- Students ---
  async getStudents(): Promise<Student[]> { return this.cache.students; }
  async getStudentsByClass(classId: string): Promise<Student[]> { 
      return this.cache.students.filter(s => s.classId === classId); 
  }
  async addStudent(student: Student): Promise<void> {
    const s = { ...student, xp: student.xp || 0, level: student.level || 1 };
    this.cache.students.push(s); this.saveCache();
    this.call('students.create', s).catch(console.error);
  }
  async updateStudent(student: Student): Promise<void> {
    const idx = this.cache.students.findIndex(s => s.id === student.id);
    if (idx !== -1) { this.cache.students[idx] = student; this.saveCache(); }
    this.call('students.update', student).catch(console.error);
  }
  async removeStudent(id: string): Promise<void> {
    this.cache.students = this.cache.students.filter(s => s.id !== id); this.saveCache();
    this.call('students.delete', { id }).catch(console.error);
  }
  async updateStudentXP(studentId: string, points: number): Promise<Student> {
    const idx = this.cache.students.findIndex(s => s.id === studentId);
    if (idx === -1) throw new Error("Student not found");
    
    const s = this.cache.students[idx];
    const newXp = (Number(s.xp) || 0) + Number(points);
    const newLevel = Math.floor(newXp / 100) + 1;
    const updated = { ...s, xp: newXp, level: newLevel };
    
    this.cache.students[idx] = updated; 
    this.saveCache();
    this.call('students.update', updated).catch(console.error);
    return updated;
  }

  // --- Parents ---
  async getParents(): Promise<Parent[]> { return this.cache.parents; }
  async addParent(parent: Parent): Promise<void> {
    this.cache.parents.push(parent); this.saveCache();
    this.call('parents.create', parent).catch(console.error);
  }
  async updateParent(parent: Parent): Promise<void> {
    const idx = this.cache.parents.findIndex(p => p.id === parent.id);
    if (idx !== -1) { this.cache.parents[idx] = parent; this.saveCache(); }
    this.call('parents.update', parent).catch(console.error);
  }
  async removeParent(id: string): Promise<void> {
    this.cache.parents = this.cache.parents.filter(p => p.id !== id); this.saveCache();
    this.call('parents.delete', { id }).catch(console.error);
  }

  // --- Attendance ---
  async getAttendance(classId: string, date: string): Promise<Attendance[]> {
    return this.cache.attendance.filter(a => a.classId === classId && a.date.startsWith(date));
  }
  async getAttendanceRange(classId: string, startDate: string, endDate: string): Promise<Attendance[]> {
    return this.cache.attendance.filter(a => {
        const d = a.date.split('T')[0];
        return a.classId === classId && d >= startDate && d <= endDate;
    });
  }
  async saveAttendance(classId: string, date: string, items: AttendanceItem[]): Promise<void> {
    this.cache.attendance = this.cache.attendance.filter(a => !(a.classId === classId && a.date.startsWith(date)));
    
    items.forEach(i => {
        this.cache.attendance.push({
            id: crypto.randomUUID(),
            classId, date, studentId: i.studentId, status: i.status, note: i.note
        });
    });
    this.saveCache();
    
    const promises = items.map(item => {
        return this.call('attendance.create', { classId, date, studentId: item.studentId, status: item.status, note: item.note || '' });
    });
    Promise.all(promises).catch(console.error);
  }
  async getStudentAttendance(studentId: string, month: number, year: number): Promise<Attendance[]> {
     const prefix = `${year}-${month < 10 ? '0'+month : month}`;
     return this.cache.attendance.filter(a => a.studentId === studentId && a.date.startsWith(prefix));
  }

  // --- Behaviors ---
  async getBehaviors(classId: string, startDate?: string, endDate?: string): Promise<Behavior[]> {
    let res = this.cache.behaviors.filter(b => b.classId === classId);
    if (startDate) res = res.filter(b => b.date.split('T')[0] >= startDate);
    if (endDate) res = res.filter(b => b.date.split('T')[0] <= endDate);
    return res.sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }
  async getStudentBehaviors(studentId: string): Promise<Behavior[]> {
    return this.cache.behaviors.filter(b => b.studentId === studentId);
  }
  async addBehavior(behavior: Behavior): Promise<void> {
    this.cache.behaviors.push(behavior); this.saveCache();
    this.call('behavior.create', behavior).catch(console.error);
  }
  async updateBehavior(behavior: Behavior): Promise<void> {
    const idx = this.cache.behaviors.findIndex(b => b.id === behavior.id);
    if(idx!==-1) { this.cache.behaviors[idx]=behavior; this.saveCache(); }
    this.call('behavior.update', behavior).catch(console.error);
  }
  async removeBehavior(id: string): Promise<void> {
    this.cache.behaviors = this.cache.behaviors.filter(b => b.id !== id); this.saveCache();
    this.call('behavior.delete', { id }).catch(console.error);
  }

  // --- Announcements ---
  async getAnnouncements(classId: string): Promise<Announcement[]> {
    const list = this.cache.announcements.filter(a => a.classId === classId);
    return list.sort((a,b) => {
        if (a.pinned === b.pinned) return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        return a.pinned ? -1 : 1;
    });
  }
  async addAnnouncement(a: Announcement): Promise<void> {
    this.cache.announcements.unshift(a); this.saveCache();
    this.call('announcements.create', a).catch(console.error);
  }
  async updateAnnouncement(a: Announcement): Promise<void> {
    const idx = this.cache.announcements.findIndex(i => i.id === a.id);
    if(idx!==-1) { this.cache.announcements[idx]=a; this.saveCache(); }
    this.call('announcements.update', a).catch(console.error);
  }
  async removeAnnouncement(id: string): Promise<void> {
    this.cache.announcements = this.cache.announcements.filter(i => i.id !== id); this.saveCache();
    this.call('announcements.delete', { id }).catch(console.error);
  }

  // --- Documents ---
  async getDocuments(classId: string): Promise<Document[]> {
    return this.cache.documents.filter(d => d.classId === classId);
  }
  async addDocument(d: Document): Promise<void> {
    this.cache.documents.unshift(d); this.saveCache();
    this.call('documents.create', d).catch(console.error);
  }
  async updateDocument(d: Document): Promise<void> {
    const idx = this.cache.documents.findIndex(i => i.id === d.id);
    if(idx!==-1) { this.cache.documents[idx]=d; this.saveCache(); }
    this.call('documents.update', d).catch(console.error);
  }
  async removeDocument(id: string): Promise<void> {
    this.cache.documents = this.cache.documents.filter(i => i.id !== id); this.saveCache();
    this.call('documents.delete', { id }).catch(console.error);
  }

  // --- Tasks ---
  async getTasks(classId: string): Promise<Task[]> {
    return this.cache.tasks.filter(t => t.classId === classId);
  }
  async addTask(t: Task): Promise<void> {
    this.cache.tasks.unshift(t); this.saveCache();
    this.call('tasks.create', t).catch(console.error);
  }
  async updateTask(t: Task): Promise<void> {
    const idx = this.cache.tasks.findIndex(i => i.id === t.id);
    if(idx!==-1) { this.cache.tasks[idx]=t; this.saveCache(); }
    this.call('tasks.update', t).catch(console.error);
  }
  async removeTask(id: string): Promise<void> {
    this.cache.tasks = this.cache.tasks.filter(i => i.id !== id); this.saveCache();
    this.call('tasks.delete', { id }).catch(console.error);
  }
  async getTaskReplies(taskId: string): Promise<TaskReply[]> {
    return this.cache.taskReplies.filter(r => r.taskId === taskId);
  }
  async replyTask(r: TaskReply): Promise<void> {
    const idx = this.cache.taskReplies.findIndex(x => x.taskId === r.taskId && x.studentId === r.studentId);
    if (idx !== -1) {
       this.cache.taskReplies[idx] = r;
       const existingId = this.cache.taskReplies[idx].id;
       this.call('taskReplies.update', { ...r, id: existingId }).catch(console.error);
    } else {
       this.cache.taskReplies.push(r);
       this.call('taskReplies.create', r).catch(console.error);
    }
    this.saveCache();
  }

  // --- Messages ---
  async getAllThreads(): Promise<MessageThread[]> {
    return this.cache.threads;
  }
  async getThreadByStudent(studentId: string): Promise<MessageThread> {
    let t = this.cache.threads.find(x => x.threadKey === studentId);
    if (t) return t;
    
    const s = this.cache.students.find(x => x.id === studentId);
    const cls = this.cache.classes.find(c => c.id === s?.classId);
    const newThread: MessageThread = {
        id: crypto.randomUUID(),
        threadKey: studentId,
        participantsJson: JSON.stringify({
            studentName: s?.fullName,
            className: cls?.className,
            teacherName: cls?.homeroomTeacher,
            parentName: 'PHHS'
        }),
        lastMessageAt: new Date().toISOString()
    };
    this.cache.threads.push(newThread);
    this.saveCache();
    
    this.call('messageThreads.create', newThread).catch(console.error);
    return newThread;
  }
  async getMessages(threadId: string): Promise<Message[]> {
    return this.cache.messages.filter(m => m.threadId === threadId);
  }
  async sendMessage(threadId: string, role: any, content: string): Promise<void> {
    const msg: Message = {
        id: crypto.randomUUID(),
        threadId, fromRole: role, content, createdAt: new Date().toISOString()
    };
    this.cache.messages.push(msg);
    const tIdx = this.cache.threads.findIndex(t => t.id === threadId);
    if (tIdx !== -1) {
        this.cache.threads[tIdx].lastMessageAt = msg.createdAt;
    }
    this.saveCache();
    
    this.call('messages.create', { threadId, fromRole: role, content }).catch(console.error);
    if (tIdx !== -1) {
       this.call('messageThreads.update', this.cache.threads[tIdx]).catch(() => {});
    }
  }

  // --- Reports (Computed Locally) ---
  async reportsWeekly(classId: string, startDate: string, endDate: string): Promise<Report> {
    const att = await this.getAttendanceRange(classId, startDate, endDate);
    const tasks = await this.getTasks(classId);
    const replies = await Promise.all(tasks.map(t => this.getTaskReplies(t.id)));
    const flatReplies = replies.flat();
    
    const totalStudents = (await this.getStudentsByClass(classId)).length;
    const absences = att.filter(a => a.status === 'Vắng').length;
    const lates = att.filter(a => a.status === 'Muộn').length;
    const totalAtt = att.length || 1;
    const rate = Math.round(((totalAtt - absences) / totalAtt) * 100);

    return { 
        id: 'r_local', title: 'Báo cáo tuần (Local)', type: 'WEEKLY', startDate, endDate, generatedDate: new Date().toISOString(), 
        content: { 
            attendanceRate: rate, totalAbsences: absences, totalLates: lates, 
            topPraise: [], topWarn: [], taskCompletionRate: 50, parentReplyCount: flatReplies.length, totalStudents 
        } 
    };
  }
  async reportsMonthly(classId: string, month: number, year: number): Promise<Report> {
     return this.reportsWeekly(classId, `${year}-${month}-01`, `${year}-${month}-30`);
  }

  // --- Questions (Game) ---
  async getQuestions(): Promise<Question[]> {
    return this.cache.questions;
  }
  async addQuestion(q: Question): Promise<void> {
    this.cache.questions.push(q); this.saveCache();
    this.call('questions.create', q).catch(console.error);
  }
  async updateQuestion(q: Question): Promise<void> {
    const idx = this.cache.questions.findIndex(i => i.id === q.id);
    if(idx!==-1) { this.cache.questions[idx]=q; this.saveCache(); }
    this.call('questions.update', q).catch(console.error);
  }
  async removeQuestion(id: string): Promise<void> {
    this.cache.questions = this.cache.questions.filter(i => i.id !== id); this.saveCache();
    this.call('questions.delete', { id }).catch(console.error);
  }
}
