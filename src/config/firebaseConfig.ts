export interface FirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId?: string;
}

/**
 * 既存の quiz-master-app / news-kentei-dashboard と共通の Firebase プロジェクト設定
 * これにより既存の学習進捗（quiz_users/{uid}）をそのまま引き継げます。
 */
export const DEFAULT_FIREBASE_CONFIG: FirebaseConfig = {
  apiKey: 'AIzaSyCN1yYQqOccWWAbSfSzbUlcS3LJUQhbzFY',
  authDomain: 'quiz-master-naisanankuru.firebaseapp.com',
  projectId: 'quiz-master-naisanankuru',
  storageBucket: 'quiz-master-naisanankuru.firebasestorage.app',
  messagingSenderId: '579035193394',
  appId: '1:579035193394:web:806ad0580ce5262ae89c2b',
};
