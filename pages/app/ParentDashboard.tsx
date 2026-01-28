
import React, { useEffect, useState } from 'react';
import provider from '../../core/provider';
import { Announcement, Behavior, BehaviorType, Student, User } from '../../core/types';
import { Bell, Star, ThumbsUp, AlertTriangle, Pin, AlertCircle } from 'lucide-react';

const ParentDashboard: React.FC = () => {
  const [student, setStudent] = useState<Student | null>(null);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [behaviors, setBehaviors] = useState<Behavior[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      // Get current logged in user
      const user = await provider.getCurrentUser();
      setCurrentUser(user);
      
      const students = await provider.getStudents();
      let currentStudent: Student | undefined;

      // Map user to student based on role and name or linkedStudentId
      if (user) {
        if (user.linkedStudentId) {
             currentStudent = students.find(s => s.id === user.linkedStudentId);
        } else if (user.role === 'STUDENT') {
          // Find student with matching name (Case insensitive trim match)
          currentStudent = students.find(s => s.fullName.toLowerCase().trim() === user.fullName.toLowerCase().trim());
        } else if (user.role === 'PARENT') {
          // Find parent record, then find linked student
          const parents = await provider.getParents();
          const parentRecord = parents.find(p => p.fullName.toLowerCase().trim() === user.fullName.toLowerCase().trim());
          if (parentRecord) {
            currentStudent = students.find(s => s.id === parentRecord.studentId);
          }
        }
      }

      // REMOVED: Fallback to students[0]. Now strictly requires a match.
      
      setStudent(currentStudent || null);

      if (currentStudent) {
        // Fetch new announcements
        const anns = await provider.getAnnouncements(currentStudent.classId);
        setAnnouncements(anns.slice(0, 5)); // Top 5

        const behs = await provider.getStudentBehaviors(currentStudent.id);
        // Get last 5
        setBehaviors(behs.slice(0, 5));
      }
      setLoading(false);
    };
    fetchData();
  }, []);

  if (loading) return <div className="p-6 text-center text-gray-500">Đang tải thông tin...</div>;

  if (!student) {
      return (
        <div className="max-w-4xl mx-auto">
             <div className="bg-white p-6 rounded-xl shadow-sm mb-6 border-l-4 border-yellow-500">
                <h1 className="text-2xl font-bold text-gray-800">Xin chào, {currentUser?.fullName}</h1>
                <div className="mt-4 flex items-start gap-3 bg-yellow-50 p-4 rounded-lg text-yellow-800">
                    <AlertCircle className="flex-shrink-0 mt-0.5" />
                    <div>
                        <p className="font-bold">Tài khoản chưa được liên kết hồ sơ học sinh</p>
                        <p className="text-sm mt-1">
                            Hệ thống không tìm thấy hồ sơ học sinh trùng khớp với tên của bạn hoặc bạn chưa được GVCN gán hồ sơ. 
                            Vui lòng liên hệ GVCN để kiểm tra lại thông tin.
                        </p>
                    </div>
                </div>
            </div>
        </div>
      );
  }

  return (
    <div className="max-w-4xl mx-auto">
      <div className="bg-white p-6 rounded-xl shadow-sm mb-6 border-l-4 border-indigo-500">
        <h1 className="text-2xl font-bold text-gray-800">
            {currentUser?.role === 'STUDENT' 
              ? `Xin chào, em ${student.fullName}`
              : `Xin chào, Phụ huynh em ${student.fullName}`
            }
        </h1>
        <p className="text-gray-500">
            Mã học sinh: {student.studentCode} | Lớp: {student.classId === 'c1' ? '10A1' : (student.classId === 'c2' ? '10A2' : '---')}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Announcements */}
        <div className="bg-white rounded-lg shadow-sm p-6">
          <h2 className="text-lg font-bold text-gray-800 mb-4 flex items-center">
            <Bell className="mr-2 text-yellow-500" /> Thông báo mới nhất
          </h2>
          <div className="space-y-4">
            {announcements.length === 0 ? (
              <p className="text-gray-400">Không có thông báo mới.</p>
            ) : (
              announcements.map(ann => (
                <div key={ann.id} className={`border-b border-gray-100 pb-3 last:border-0 last:pb-0 ${ann.pinned ? 'bg-yellow-50 -mx-2 px-2 rounded' : ''}`}>
                  <div className="flex items-center gap-2">
                    {ann.pinned && <Pin size={12} className="text-yellow-600 fill-yellow-600" />}
                    <p className="font-semibold text-gray-800">{ann.title}</p>
                  </div>
                  <p className="text-sm text-gray-600 mt-1 line-clamp-2">{ann.content}</p>
                  <p className="text-xs text-gray-400 mt-2">{new Date(ann.createdAt).toLocaleDateString()}</p>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Behavior */}
        <div className="bg-white rounded-lg shadow-sm p-6">
          <h2 className="text-lg font-bold text-gray-800 mb-4 flex items-center">
            <Star className="mr-2 text-blue-500" /> Nhận xét gần đây
          </h2>
          <div className="space-y-4">
            {behaviors.length === 0 ? (
              <p className="text-gray-400">Chưa có nhận xét nào.</p>
            ) : (
              behaviors.map(beh => (
                <div key={beh.id} className="flex items-start bg-gray-50 p-3 rounded">
                   <div className={`mt-1 rounded-full p-1 mr-3 ${beh.type === BehaviorType.PRAISE ? 'bg-green-100 text-green-600' : 'bg-red-100 text-red-600'}`}>
                     {beh.type === BehaviorType.PRAISE ? <ThumbsUp size={14} /> : <AlertTriangle size={14} />}
                   </div>
                  <div>
                    <span className="text-sm font-semibold block">{beh.type}</span>
                    <span className="text-sm text-gray-600">{beh.content}</span>
                    <span className="text-xs text-gray-400 block mt-1">{new Date(beh.date).toLocaleDateString('vi-VN')}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ParentDashboard;
