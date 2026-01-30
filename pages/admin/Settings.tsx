import React, { useEffect, useState } from 'react';
import provider from '../../core/provider';
import { Settings as SettingsIcon, RefreshCw, ShieldCheck, CheckCircle, AlertCircle, Server } from 'lucide-react';
import { User } from '../../core/types';

const SettingsPage: React.FC = () => {
  const [status, setStatus] = useState<'idle' | 'checking' | 'connected' | 'error'>('idle');
  const [message, setMessage] = useState('');
  const [currentUser, setCurrentUser] = useState<User | null>(null);

  useEffect(() => {
    provider.getCurrentUser().then(u => {
      setCurrentUser(u);
      if (u?.role === 'ADMIN') {
        checkStatus();
      }
    });
  }, []);

  const checkStatus = async () => {
    setStatus('checking');
    setMessage('Đang kết nối Serverless Proxy...');
    const isConnected = await provider.checkConnection();
    if (isConnected) {
      setStatus('connected');
      setMessage('Kết nối thành công! Server Proxy hoạt động tốt.');
    } else {
      setStatus('error');
      setMessage('Không thể kết nối. Vui lòng kiểm tra biến môi trường Server.');
    }
  };

  if (currentUser && currentUser.role !== 'ADMIN') {
    return (
      <div className="flex flex-col items-center justify-center h-full text-center p-10">
        <div className="bg-red-100 p-4 rounded-full mb-4">
           <ShieldCheck size={48} className="text-red-500" />
        </div>
        <h2 className="text-2xl font-bold text-gray-800 mb-2">Quyền truy cập bị hạn chế</h2>
        <p className="text-gray-600">Trang này dành riêng cho Quản trị viên hệ thống.</p>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto">
      <h1 className="text-2xl font-bold text-gray-800 mb-6 flex items-center">
        <SettingsIcon className="mr-2" /> Cấu Hình Hệ Thống (Serverless)
      </h1>

      <div className="bg-white p-8 rounded-lg shadow-sm border border-gray-100">
        
        {/* Banner Info */}
        <div className="bg-green-50 border border-green-200 rounded-lg p-6 mb-8">
           <div className="flex items-start gap-4">
              <div className="bg-green-100 p-2 rounded-full text-green-700">
                 <Server size={32} />
              </div>
              <div>
                 <h3 className="text-lg font-bold text-green-800">Kiến trúc Serverless Proxy an toàn</h3>
                 <p className="text-green-700 text-sm mt-2 leading-relaxed">
                    Hệ thống đang hoạt động ở chế độ bảo mật cao. 
                    Mọi kết nối API được xử lý thông qua Serverless Function (Netlify/Vercel) để ẩn thông tin nhạy cảm.
                 </p>
                 <p className="text-green-700 text-sm mt-2 font-medium">
                    Bạn không cần (và không thể) nhập API Key trên giao diện này.
                 </p>
              </div>
           </div>
        </div>

        {/* Status Check */}
        <div className="mb-8">
           <div className="flex items-center justify-between bg-gray-50 p-5 rounded-lg border border-gray-200">
              <div className="flex items-center gap-3">
                 <div className="relative">
                    <div className={`w-4 h-4 rounded-full ${
                      status === 'connected' ? 'bg-green-500' :
                      status === 'error' ? 'bg-red-500' :
                      'bg-gray-400 animate-pulse'
                    }`}></div>
                    {status === 'connected' && (
                       <div className="absolute top-0 right-0 -mr-1 -mt-1 w-2 h-2 rounded-full bg-green-400 animate-ping"></div>
                    )}
                 </div>
                 <div className="flex flex-col">
                    <span className={`font-bold ${
                        status === 'connected' ? 'text-green-700' :
                        status === 'error' ? 'text-red-700' :
                        'text-gray-600'
                    }`}>
                        {status === 'checking' ? 'Đang kiểm tra...' : 
                        status === 'connected' ? 'Hệ thống Trực tuyến' : 'Mất kết nối Backend'}
                    </span>
                    <span className="text-xs text-gray-500">{message}</span>
                 </div>
              </div>
              
              <button 
                onClick={checkStatus}
                disabled={status === 'checking'}
                className="px-4 py-2 bg-white border border-gray-300 shadow-sm rounded-md text-sm text-gray-700 hover:bg-gray-50 flex items-center transition-all active:scale-95 disabled:opacity-50"
              >
                <RefreshCw size={16} className={`mr-2 ${status === 'checking' ? 'animate-spin' : ''}`} /> 
                Kiểm tra kết nối
              </button>
           </div>
        </div>

        {/* Configuration Instructions */}
        <div className="border-t border-gray-100 pt-6">
           <h4 className="font-bold text-gray-800 mb-4">Hướng dẫn cập nhật cấu hình</h4>
           <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-gray-50 p-4 rounded-lg">
                 <h5 className="font-bold text-gray-700 mb-2 flex items-center">
                    <img src="https://www.netlify.com/v3/img/components/logomark.png" alt="Netlify" className="w-5 h-5 mr-2" />
                    Dành cho Netlify
                 </h5>
                 <ol className="list-decimal list-inside text-sm text-gray-600 space-y-2">
                    <li>Truy cập <strong>Site settings</strong> &gt; <strong>Environment variables</strong>.</li>
                    <li>Thêm key <code>GAS_URL</code>: <em>Link Web App Google Script</em>.</li>
                    <li>Thêm key <code>GAS_SECRET_KEY</code>: <em>Chuỗi bí mật trong Code.gs</em>.</li>
                    <li>Redeploy site.</li>
                 </ol>
              </div>

              <div className="bg-black text-white p-4 rounded-lg">
                 <h5 className="font-bold mb-2 flex items-center">
                    <svg className="w-5 h-5 mr-2" viewBox="0 0 1155 1000" fill="#fff"><path d="M577.344 0L1154.69 1000H0L577.344 0Z"/></svg>
                    Dành cho Vercel
                 </h5>
                 <ol className="list-decimal list-inside text-sm text-gray-300 space-y-2">
                    <li>Truy cập <strong>Settings</strong> &gt; <strong>Environment Variables</strong>.</li>
                    <li>Thêm key <code>GAS_URL</code> và <code>GAS_SECRET_KEY</code>.</li>
                    <li>Chọn môi trường (Production/Preview).</li>
                    <li>Redeploy project.</li>
                 </ol>
              </div>
           </div>
        </div>

      </div>
    </div>
  );
};

export default SettingsPage;