'use strict';

// Offline test: operations sharing the same templated `path` must stay distinct
// (via `flatPath`) and the resulting document must be valid OpenAPI 3.
const assert = require('assert');
const validator = require('oas-validator');
const converter = require('../src/index.js');

function method(id, httpMethod, path, flatPath, paramName, extra) {
  return Object.assign({
    id,
    httpMethod,
    path,
    flatPath,
    description: id,
    parameterOrder: [paramName],
    parameters: {
      [paramName]: {
        type: 'string',
        location: 'path',
        required: true,
        description: 'Resource name.',
        pattern: '^[^/]+$'
      }
    },
    response: { $ref: 'Empty' },
    scopes: ['https://www.googleapis.com/auth/cloud-platform']
  }, extra);
}

const discovery = {
  discoveryVersion: 'v1',
  protocol: 'rest',
  title: 'Fixture',
  description: 'Fixture',
  ownerName: 'Google',
  ownerDomain: 'google.com',
  version: 'v1',
  rootUrl: 'https://fixture.googleapis.com/',
  servicePath: '',
  auth: { oauth2: { scopes: { 'https://www.googleapis.com/auth/cloud-platform': { description: 'all' } } } },
  schemas: { Empty: { id: 'Empty', type: 'object', properties: {} } },
  resources: {
    projects: {
      resources: {
        things: {
          methods: {
            get: method('fixture.projects.things.get', 'GET', 'v1/{+name}',
              'v1/projects/{projectsId}/things/{thingsId}', 'name'),
            pause: method('fixture.projects.things.pause', 'POST', 'v1/{+name}:pause',
              'v1/projects/{projectsId}/things/{thingsId}:pause', 'name'),
            list: method('fixture.projects.things.list', 'GET', 'v1/{+parent}/things',
              'v1/projects/{projectsId}/things', 'parent')
          }
        }
      }
    },
    folders: {
      resources: {
        things: {
          methods: {
            get: method('fixture.folders.things.get', 'GET', 'v1/{+name}',
              'v1/folders/{foldersId}/things/{thingsId}', 'name')
          }
        }
      }
    }
  }
};

(async () => {
  const openapi = converter.convert(discovery);

  assert.deepStrictEqual(Object.keys(openapi.paths).sort(), [
    '/v1/folders/{foldersId}/things/{thingsId}',
    '/v1/projects/{projectsId}/things',
    '/v1/projects/{projectsId}/things/{thingsId}',
    '/v1/projects/{projectsId}/things/{thingsId}:pause'
  ]);

  const get = openapi.paths['/v1/projects/{projectsId}/things/{thingsId}'].get;
  assert.deepStrictEqual(get.parameters.map(p => p.name), ['projectsId', 'thingsId']);
  assert.ok(get.parameters.every(p => p.in === 'path' && p.required === true));
  assert.strictEqual(get.parameters[0]['x-google-original-param'], 'name');
  assert.strictEqual(get.parameters[0]['x-google-param-pattern'], '^[^/]+$');

  await validator.validate(openapi, {});
  console.log('flatpath test passed');
})().catch(err => {
  console.error(err);
  process.exit(1);
});
