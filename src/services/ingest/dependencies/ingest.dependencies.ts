import defaultEventProducer, {
  type EventProducer,
} from '../../../shared/events/producer/event-producer.js';
import { IngestController } from '../controller/ingest.controller.js';
import { IngestService } from '../service/ingest.service.js';

export interface IngestContainerOverrides {
  eventProducer?: Pick<EventProducer, 'publishApiHit'>;
}

export function createIngestContainer(overrides: IngestContainerOverrides = {}) {
  const eventProducer = overrides.eventProducer ?? defaultEventProducer;

  const services = {
    ingestService: new IngestService({ eventProducer }),
  };

  const controllers = {
    ingestController: new IngestController(services),
  };

  return { services, controllers };
}

const ingestContainer = createIngestContainer();

export default ingestContainer;
