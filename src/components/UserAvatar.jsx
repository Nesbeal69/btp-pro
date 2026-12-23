// Photo du profil, sinon initiale.
export default function UserAvatar({ user, size = 'h-9 w-9' }) {
  return user.photoURL ? (
    <img src={user.photoURL} alt="" className={`${size} shrink-0 rounded-full border-2 border-blue-600/30 object-cover`} />
  ) : (
    <span className={`${size} flex shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-blue-800`}>
      {user.initial}
    </span>
  );
}
