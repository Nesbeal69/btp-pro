import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

let server;
let AccessRightFields;
let SecurityPage;
before(async () => {
  server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
  ({ default: SecurityPage } = await server.ssrLoadModule('/src/components/security/SecurityPage.jsx'));
  ({ AccessRightFields } = await server.ssrLoadModule('/src/components/access/MemberRights.jsx'));
});
after(async () => { await server?.close(); });

const t = (key, params) => (params ? `${key}:${Object.values(params).join()}` : key);
const talk = { firestoreId: 'c1', title: 'Port du casque', summary: 'Zone B', meetingDate: '2026-12-26', projectCode: 'SITE', shareScope: 'all', teamId: null, authorName: 'Ana', attendees: [{ uid: 'u', name: 'Bob' }] };
const render = props => renderToStaticMarkup(React.createElement(SecurityPage, {
  t, dateLocale: 'fr-FR', myProjectCode: 'SITE', authUserUid: 'u', currentUser: { name: 'Bob' }, reportFirebaseError() {},
  projectRoster: [
    { uid: 'u', name: 'Bob', isFieldWorker: true, membershipStatus: 'approved', membershipId: 'u_SITE' },
    { uid: 'x', name: 'Refusé', isFieldWorker: true, membershipStatus: 'rejected', membershipId: 'x_SITE' },
  ],
  securityTalks: [talk], securityTalksLoading: false, securityTalksError: '', securitySignaturesByTalkId: {},
  securitySignatureContext: { uid: 'u', projectCode: 'SITE', hasProjectAccess: true }, securityTalkTeamOptions: [],
  securityTalkScope: { shareScope: 'all', teamId: '' }, canPublishSecurityToProject: true, securityTalkFilter: 'all', setSecurityTalkFilter() {},
  securityTalkTeamFilter: 'all', setSecurityTalkTeamFilter() {}, setSecurityTalkForm() {},
  securityTalkForm: { title: 'Brouillon', meetingDate: '2026-12-26', summary: '', shareScope: 'all', teamId: '', attendeeUids: ['u'] }, ...props,
}));

test('onglet Sécurité : causerie, signature à faire, brouillon et participants validés seulement', () => {
  const html = render();
  assert.match(html, /Port du casque/);
  assert.match(html, /security\.sign</);
  assert.match(html, /value="Brouillon"/);
  assert.doesNotMatch(html, /Refusé/);
  const signed = render({ securitySignaturesByTalkId: { c1: [{ firestoreId: 'u', signerUid: 'u', signerName: 'Bob', signatureData: 'data:image/png;base64,AA==' }] } });
  assert.match(signed, /security\.signatureSigned/);
  assert.doesNotMatch(signed, /security\.sign</);
  assert.match(render({ securityTalks: [], securityTalksLoading: true }), /security\.loading/);
});

test('P3-14 : la case Pointage n’est pas proposée à un membre du bureau', () => {
  const rights = props => renderToStaticMarkup(React.createElement(AccessRightFields, { t, value: { canViewPointage: true }, onPatch() {}, ...props }));
  assert.match(rights({}), /nav\.attendance/);
  assert.doesNotMatch(rights({ office: true }), /nav\.attendance/);
  assert.match(rights({ office: true }), /nav\.planning/);
});
