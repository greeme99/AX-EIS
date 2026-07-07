import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ResponseInterceptor } from './common/response.interceptor';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix('api/eis');
  app.useGlobalInterceptors(new ResponseInterceptor());
  app.enableCors(); // 프로토타입(file:// 또는 localhost) 연동용. 운영 시 origin 제한
  await app.listen(process.env.PORT ?? 3001);
  console.log(`AX-EIS API listening on :${process.env.PORT ?? 3001}`);
}
bootstrap();
