# production-probe

This workspace opens the probe page of the deployed plover apps in Chrome and in the WebKit of an iPhone, so that an error of the browser and one of the Worker reach `worker-logs` from production.

`src/browser-walk` holds the browser steps. The tests of `apps/plover-todo` walk the sample app with the same steps.
