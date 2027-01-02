import {
  Controller,
  BadGatewayException,
  ForbiddenException,
  Get,
  HttpCode,
  NotFoundException,
  Post,
  Query,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { AuthService } from './auth.service.js';
import { Public } from './public.decorator.js';

type AuthenticatedRequest = Request & {
  user?: { sub: string; email: string };
};

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Get('config')
  @Public()
  getConfig() {
    return this.authService.getConfig();
  }

  @Get('google')
  @Public()
  async startGoogleLogin(
    @Query('returnTo') returnTo: unknown,
    @Res() response: Response,
  ): Promise<void> {
    response.redirect(
      await this.authService.startGoogleLogin(
        typeof returnTo === 'string' ? returnTo : undefined,
        response,
      ),
    );
  }

  @Get('google/callback')
  @Public()
  async googleCallback(
    @Query('code') code: unknown,
    @Query('state') state: unknown,
    @Query('error') googleError: unknown,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    this.authService.assertAuthenticationEnabled();
    if (typeof googleError === 'string') {
      if (typeof state !== 'string') {
        throw new UnauthorizedException(
          'Google authorization response is incomplete',
        );
      }
      this.authService.cancelGoogleLogin(
        state,
        request.cookies ?? {},
        response,
      );
      response.redirect('/login?authError=google_denied');
      return;
    }
    if (typeof code !== 'string' || typeof state !== 'string') {
      throw new UnauthorizedException(
        'Google authorization response is incomplete',
      );
    }

    try {
      const returnTo = await this.authService.completeGoogleLogin(
        code,
        state,
        request.cookies ?? {},
        response,
      );
      response.redirect(returnTo);
    } catch (error) {
      if (
        error instanceof UnauthorizedException ||
        error instanceof NotFoundException ||
        error instanceof BadGatewayException
      ) {
        response.redirect('/login?authError=google_failed');
        return;
      }
      if (error instanceof ForbiddenException) {
        response.redirect('/login?authError=account_not_allowed');
        return;
      }
      throw error;
    }
  }

  @Get('session')
  getSession(@Req() request: AuthenticatedRequest) {
    this.authService.assertAuthenticationEnabled();
    if (!request.user) {
      throw new UnauthorizedException('Authentication required');
    }
    return this.authService.getSession(request.user);
  }

  @Post('logout')
  @Public()
  @HttpCode(204)
  logout(@Res() response: Response): void {
    this.authService.logout(response);
    response.status(204).send();
  }
}
