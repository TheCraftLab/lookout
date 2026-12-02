// La commande de secours : quand plus personne ne peut se connecter
// (par exemple le seul admin a oublié son mot de passe).
//
//   docker exec lookout lookout-reset            → liste les comptes
//   docker exec lookout lookout-reset camille      → mot de passe provisoire pour camille
//
// Le mot de passe provisoire est à changer à la connexion suivante.
// Les sessions ouvertes de ce compte sont fermées.

import { getDb, openDb, userByLogin } from './db.js'
import { destroyUserSessions, hashPassword, tempPassword } from './auth.js'

openDb()
const login = (process.argv[2] ?? '').trim().toLowerCase()

if (!login) {
  const users = getDb().prepare('SELECT login, name, role FROM users ORDER BY created_at').all() as { login: string; name: string; role: string }[]
  console.log('Usage : lookout-reset <identifiant>\n')
  console.log(users.length ? 'Comptes / Accounts :' : 'Aucun compte / No account yet.')
  for (const u of users) console.log(`  ${u.login.padEnd(20)} ${u.name}${u.role === 'admin' ? ' (admin)' : ''}`)
  process.exit(0)
}

const user = userByLogin(login)
if (!user) {
  console.error(`Aucun compte « ${login} ». Lance lookout-reset sans rien pour voir la liste.`)
  console.error(`No account "${login}". Run lookout-reset alone to see the list.`)
  process.exit(1)
}
const password = tempPassword()
getDb().prepare('UPDATE users SET pass_hash = ?, must_change = 1 WHERE id = ?').run(await hashPassword(password), user.id)
destroyUserSessions(user.id)
console.log(`Mot de passe provisoire pour ${user.login} / Temporary password for ${user.login} :\n\n    ${password}\n`)
console.log('À changer à la prochaine connexion. / To be changed at next login.')
process.exit(0)
