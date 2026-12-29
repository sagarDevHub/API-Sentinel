import { HydratedDocument, Model } from 'mongoose';

export abstract class BaseRepository<T> {
  protected readonly model: Model<T>;

  constructor(model: Model<T>) {
    this.model = model;
  }

  abstract create(data: Partial<T>): Promise<HydratedDocument<T>>;
  abstract findById(id: string): Promise<HydratedDocument<T> | null>;
  abstract findByUsername(username: string): Promise<HydratedDocument<T> | null>;
  abstract findByEmail(email: string): Promise<HydratedDocument<T> | null>;
  abstract findAll(): Promise<HydratedDocument<T>[]>;
}

export default BaseRepository;
