// Photo du profil, sinon initiales. `tone` : couleur de fond (équipe du collaborateur), texte toujours blanc.
export default function UserAvatar({ user, size = 'h-9 w-9', tone = 'bg-blue-600', shape = 'rounded-full', text = 'text-xs' }) {
  return user.photoURL ? (
    <img src={user.photoURL} alt="" className={`${size} ${shape} shrink-0 border-2 border-white object-cover shadow-md`} />
  ) : (
    <span aria-hidden="true" className={`${size} ${shape} ${tone} ${text} flex shrink-0 items-center justify-center font-extrabold text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.35),inset_0_-2px_0_rgb(11_17_32/0.2),0_2px_4px_rgb(18_26_44/0.25)]`}>
      {user.initial}
    </span>
  );
}
