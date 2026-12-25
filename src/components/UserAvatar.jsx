// Photo du profil, sinon initiales. `tone` : couleur de fond (équipe du collaborateur), texte toujours blanc.
export default function UserAvatar({ user, size = 'h-9 w-9', tone = 'bg-slate-700', shape = 'rounded-full', text = 'text-xs' }) {
  return user.photoURL ? (
    <img src={user.photoURL} alt="" className={`${size} ${shape} shrink-0 border border-slate-200 object-cover`} />
  ) : (
    <span aria-hidden="true" className={`${size} ${shape} ${tone} ${text} flex shrink-0 items-center justify-center font-semibold text-white`}>
      {user.initial}
    </span>
  );
}
